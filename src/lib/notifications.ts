import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { STALE_DAYS, daysSince, stockSince } from '@/lib/car-cycle'
import { addDays, localToUtc, todayLocal } from '@/lib/tz'
import type { Action, Module } from '@/lib/context'

export type Notice = {
  /** ثابت لنفس الحدث علشان نعرف اتشاف ولا لأ */
  id: string
  kind: 'approval' | 'cheque_overdue' | 'cheque_due' | 'reservation' | 'import' | 'crm' | 'appointment' | 'installment' | 'stale' | 'transfer'
  tone: 'red' | 'amber' | 'blue'
  /** نصوص عربية بتتترجم في الواجهة؛ {0} {1} بيتبدلوا من args */
  title: string
  args?: (string | number)[]
  sub?: string
  href: string
  at: string
}

type Allow = (m: Module, a?: Action) => boolean

/**
 * بيجمع كل اللي محتاج انتباه دلوقتي من الجداول نفسها (مفيش جدول تنبيهات منفصل):
 * مستندات مستنية اعتماد، شيكات مستحقة، حجوزات بتخلص، طلبات استيراد واصلة، مواعيد النهارده، وتنبيهات فريق المبيعات.
 */
export async function loadNotices(sb: SupabaseClient, tenantId: string, allow: Allow, userId: string | null): Promise<Notice[]> {
  const today = todayLocal()
  const soon = addDays(today, 3)
  const now = new Date()
  const in48h = new Date(now.getTime() + 48 * 3600e3).toISOString()
  const dayStart = localToUtc(today).toISOString()
  const dayEnd = localToUtc(addDays(today, 1)).toISOString()
  const canApprove = allow('payments', 'post') || allow('sales', 'post') || allow('purchases', 'post') || allow('expenses', 'post')
  const head = { count: 'exact' as const, head: true }
  const none = Promise.resolve({ data: null, count: 0, error: null })

  const [pay, sale, purch, exp, fin, cheques, res, imports, appts, crm, inst, stock, transfers] = await Promise.all([
    canApprove ? sb.from('payments').select('id', head).eq('tenant_id', tenantId).eq('status', 'draft') : none,
    canApprove ? sb.from('sales').select('id', head).eq('tenant_id', tenantId).eq('status', 'draft') : none,
    canApprove ? sb.from('car_purchases').select('id', head).eq('tenant_id', tenantId).eq('status', 'draft') : none,
    canApprove ? sb.from('car_expenses').select('id', head).eq('tenant_id', tenantId).eq('status', 'draft') : none,
    canApprove ? sb.from('finance_docs').select('id', head).eq('tenant_id', tenantId).eq('status', 'draft') : none,
    allow('payments')
      ? sb
          .from('cheques')
          .select('id, direction, cheque_no, amount, due_date, party:parties!cheques_tenant_id_party_id_fkey(name)')
          .eq('tenant_id', tenantId)
          .eq('status', 'pending')
          .lte('due_date', soon)
          .order('due_date')
          .limit(20)
      : none,
    allow('reservations') || allow('sales')
      ? sb
          .from('reservations')
          .select('id, car_id, expires_at, party:parties!reservations_tenant_id_party_id_fkey(name), car:cars!reservations_tenant_id_car_id_fkey(make, model)')
          .eq('tenant_id', tenantId)
          .eq('status', 'active')
          .not('expires_at', 'is', null)
          .lte('expires_at', in48h)
          .order('expires_at')
          .limit(20)
      : none,
    allow('cars')
      ? sb
          .from('import_orders')
          .select('id, order_no, make, model, expected_arrival, status')
          .eq('tenant_id', tenantId)
          .not('status', 'in', '(arrived,delivered,cancelled)')
          .not('expected_arrival', 'is', null)
          .lte('expected_arrival', soon)
          .order('expected_arrival')
          .limit(20)
      : none,
    allow('calendar')
      ? (() => {
          let q = sb
            .from('appointments')
            .select('id', head)
            .eq('tenant_id', tenantId)
            .eq('status', 'scheduled')
            .gte('starts_at', now.toISOString())
            .lt('starts_at', dayEnd)
          if (userId && !allow('calendar', 'edit')) q = q.eq('assigned_to', userId)
          return q
        })()
      : none,
    allow('crm') && userId ? sb.rpc('crm_alerts', { p_tenant: tenantId }) : none,
    allow('payments') || allow('sales')
      ? sb.rpc('installment_rows', { p_tenant: tenantId }).gt('remaining', 0).lte('due_date', soon).order('due_date').limit(200)
      : none,
    allow('cars', 'edit') ? sb.from('cars').select('id, acquired_at, consignment_received_at, created_at').eq('tenant_id', tenantId).in('status', ['available', 'in_maintenance']).limit(1000) : none,
    allow('cars', 'edit') ? sb.from('car_transfers').select('id', head).eq('tenant_id', tenantId).eq('status', 'sent') : none,
  ])

  const out: Notice[] = []
  const drafts = [pay, sale, purch, exp, fin].reduce((a, r) => a + (r.count ?? 0), 0)
  if (drafts > 0)
    out.push({ id: `approval:${drafts}:${today}`, kind: 'approval', tone: 'blue', title: '{0} مستند مستني اعتمادك', args: [drafts], href: '/approvals', at: now.toISOString() })

  type Chq = { id: string; direction: string; cheque_no: string; amount: number; due_date: string; party: { name: string } | null }
  for (const c of (cheques.data ?? []) as unknown as Chq[]) {
    const overdue = c.due_date < today
    out.push({
      id: `cheque:${c.id}:${overdue ? 'over' : 'due'}`,
      kind: overdue ? 'cheque_overdue' : 'cheque_due',
      tone: overdue ? 'red' : 'amber',
      title: c.direction === 'in' ? (overdue ? 'شيك وارد فات ميعاده: {0}' : 'شيك وارد مستحق قريب: {0}') : overdue ? 'شيك صادر فات ميعاده: {0}' : 'شيك صادر مستحق قريب: {0}',
      args: [Number(c.amount).toLocaleString('en-US')],
      sub: [c.party?.name, `#${c.cheque_no}`, c.due_date].filter(Boolean).join(' · '),
      href: '/cheques',
      at: localToUtc(c.due_date).toISOString(),
    })
  }

  // المتأخر بيتجمع في تنبيه لكل عميل علشان القايمة ما تتزحمش
  type Inst = { sale_id: string; seq: number; due_date: string; remaining: number; customer_name: string; car: string; cheque: string | null }
  const bySale = new Map<string, Inst[]>()
  for (const r of (inst.data ?? []) as unknown as Inst[]) if (!r.cheque) bySale.set(r.sale_id, [...(bySale.get(r.sale_id) ?? []), r])
  for (const [sale, rows] of [...bySale].slice(0, 20)) {
    const late = rows.filter((r) => r.due_date < today)
    const use = late.length ? late : rows
    out.push({
      id: `inst:${sale}:${use[0].due_date}:${late.length}`,
      kind: 'installment',
      tone: late.length ? 'red' : 'amber',
      title: late.length ? 'أقساط متأخرة: {0}' : 'قسط مستحق قريب: {0}',
      args: [use.reduce((a, r) => a + Number(r.remaining), 0).toLocaleString('en-US')],
      sub: [use[0].customer_name, use[0].car, use[0].due_date].join(' · '),
      href: `/sales/${sale}`,
      at: localToUtc(use[0].due_date).toISOString(),
    })
  }

  type Res = { id: string; car_id: string; expires_at: string; party: { name: string } | null; car: { make: string; model: string } | null }
  for (const r of (res.data ?? []) as unknown as Res[]) {
    const expired = r.expires_at < now.toISOString()
    out.push({
      id: `res:${r.id}:${expired ? 'x' : 's'}`,
      kind: 'reservation',
      tone: expired ? 'red' : 'amber',
      title: expired ? 'حجز خلص ولسه مفتوح: {0}' : 'حجز هيخلص خلال يومين: {0}',
      args: [r.car ? `${r.car.make} ${r.car.model}` : ''],
      sub: r.party?.name ?? undefined,
      href: `/cars/${r.car_id}`,
      at: r.expires_at,
    })
  }

  type Imp = { id: string; order_no: number; make: string; model: string; expected_arrival: string }
  for (const o of (imports.data ?? []) as unknown as Imp[]) {
    const late = o.expected_arrival < today
    out.push({
      id: `imp:${o.id}:${o.expected_arrival}`,
      kind: 'import',
      tone: late ? 'red' : 'blue',
      title: late ? 'طلب استيراد متأخر عن ميعاد الوصول: {0}' : 'طلب استيراد واصل قريب: {0}',
      args: [`#${o.order_no} ${o.make} ${o.model}`],
      sub: o.expected_arrival,
      href: `/imports/${o.id}`,
      at: localToUtc(o.expected_arrival).toISOString(),
    })
  }

  const stale = ((stock.data ?? []) as unknown as { acquired_at: string | null; consignment_received_at: string | null; created_at: string }[]).filter((c) => daysSince(stockSince(c), today) > STALE_DAYS).length
  if (stale > 0) out.push({ id: `stale:${today.slice(0, 7)}:${stale}`, kind: 'stale', tone: 'amber', title: '{0} عربية راكدة في المخزون', args: [stale], href: '/cars?stale=1', at: dayStart })
  if ((transfers.count ?? 0) > 0)
    out.push({ id: `transfer:${today}:${transfers.count}`, kind: 'transfer', tone: 'blue', title: '{0} عربية في الطريق مستنية استلام', args: [transfers.count ?? 0], href: '/transfers', at: dayStart })

  if ((appts.count ?? 0) > 0)
    out.push({ id: `appt:${today}:${appts.count}`, kind: 'appointment', tone: 'blue', title: 'عندك {0} موعد النهارده', args: [appts.count ?? 0], href: '/calendar', at: dayStart })

  const crmRows = (crm.data ?? []) as { kind: string }[]
  if (crmRows.length)
    out.push({ id: `crm:${today}:${crmRows.length}`, kind: 'crm', tone: 'amber', title: '{0} تنبيه على فريق المبيعات', args: [crmRows.length], href: '/crm/targets', at: now.toISOString() })

  const rank = { red: 0, amber: 1, blue: 2 }
  return out.sort((a, b) => rank[a.tone] - rank[b.tone] || a.at.localeCompare(b.at))
}
