import { allRows } from '@/lib/all-rows'
import type Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addDays, localToUtc, todayLocal, utcToLocal } from '@/lib/tz'

/**
 * أدوات القراءة اللي المساعد والوكيل بيستخدموها. كلها بتشتغل بعميل Supabase اللي اتبعت لها،
 * فلو هو عميل الموظف، صلاحياته (RLS) بتتطبق على كل استعلام.
 */
export const READ_TOOLS: Anthropic.Tool[] = [
  {
    name: 'dashboard_summary',
    description: 'Showroom snapshot: cars in stock by status, cash in boxes, receivables/payables, sales this month.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'search_cars',
    description: 'Search the car inventory. Use for questions about available cars, prices, makes, years.',
    input_schema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Free text matched against make, model, trim, color' },
        status: { type: 'string', enum: ['available', 'reserved', 'sold', 'in_maintenance', 'draft', 'any'], description: 'Default available' },
        max_price: { type: 'number' },
        min_price: { type: 'number' },
        min_year: { type: 'number' },
        condition: { type: 'string', enum: ['new', 'used'] },
      },
    },
  },
  {
    name: 'list_leads',
    description: 'List CRM leads. Filter by stage, text (name/phone/interest), or only those with follow-ups due.',
    input_schema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        stage: { type: 'string', enum: ['new', 'contacted', 'visit', 'test_drive', 'negotiation', 'won', 'lost'] },
        due_only: { type: 'boolean' },
      },
    },
  },
  {
    name: 'party_balances',
    description: 'Balances of customers, showrooms, suppliers, financiers. Positive = they owe us, negative = we owe them.',
    input_schema: { type: 'object', properties: { text: { type: 'string' } } },
  },
  {
    name: 'list_appointments',
    description: 'Calendar appointments between two dates (YYYY-MM-DD, inclusive). Defaults to today.',
    input_schema: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' } } },
  },
  {
    name: 'pending_approvals',
    description: 'Draft documents waiting for a manager/accountant to approve and post.',
    input_schema: { type: 'object', properties: {} },
  },
]

type Args = Record<string, unknown>
const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const like = (v: string) => `%${v.replace(/[%_,()]/g, ' ')}%`

export async function runReadTool(sb: SupabaseClient, tenantId: string, name: string, a: Args): Promise<unknown> {
  switch (name) {
    case 'dashboard_summary': {
      const month = todayLocal().slice(0, 8) + '01'
      const [stock, boxes, bal, sales] = await Promise.all([
        sb.from('cars').select('status').eq('tenant_id', tenantId).neq('status', 'sold'),
        sb.from('cash_box_balances').select('name, balance').eq('tenant_id', tenantId),
        allRows<{ net_balance: number }>(() => sb.from('party_balances').select('net_balance').eq('tenant_id', tenantId), ['party_id']),
        sb.from('sales').select('sale_price').eq('tenant_id', tenantId).eq('status', 'posted').gte('sale_date', month),
      ])
      const byStatus: Record<string, number> = {}
      for (const r of stock.data ?? []) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1
      const b = (bal.data ?? []).map((r) => Number(r.net_balance))
      return {
        cars_by_status: byStatus,
        cash_boxes: boxes.error ? 'no access' : boxes.data,
        receivable_total: bal.error ? 'no access' : b.filter((x) => x > 0).reduce((x, y) => x + y, 0),
        payable_total: bal.error ? 'no access' : -b.filter((x) => x < 0).reduce((x, y) => x + y, 0),
        sales_this_month: sales.error ? 'no access' : { count: sales.data?.length ?? 0, total: (sales.data ?? []).reduce((x, r) => x + Number(r.sale_price), 0) },
      }
    }
    case 'search_cars': {
      let q = sb
        .from('cars')
        .select('id, make, model, trim, model_year, condition, color, mileage_km, ownership, asking_price, status, plate_no')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false })
        .limit(25)
      const st = s(a.status) ?? 'available'
      if (st !== 'any') q = q.eq('status', st)
      const tx = s(a.text)
      if (tx) q = q.or(`make.ilike.${like(tx)},model.ilike.${like(tx)},trim.ilike.${like(tx)},color.ilike.${like(tx)}`)
      if (n(a.max_price) !== undefined) q = q.lte('asking_price', n(a.max_price)!)
      if (n(a.min_price) !== undefined) q = q.gte('asking_price', n(a.min_price)!)
      if (n(a.min_year) !== undefined) q = q.gte('model_year', n(a.min_year)!)
      if (s(a.condition)) q = q.eq('condition', s(a.condition)!)
      const { data, error } = await q
      return error ? { error: error.message } : data
    }
    case 'list_leads': {
      let q = sb
        .from('leads')
        .select('id, name, phone, source, stage, interest, budget, next_follow_up, created_at')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false })
        .limit(30)
      if (s(a.stage)) q = q.eq('stage', s(a.stage)!)
      const tx = s(a.text)
      if (tx) q = q.or(`name.ilike.${like(tx)},phone.ilike.${like(tx)},interest.ilike.${like(tx)}`)
      if (a.due_only) q = q.lte('next_follow_up', todayLocal()).not('stage', 'in', '(won,lost)')
      const { data, error } = await q
      return error ? { error: 'no access to CRM' } : data
    }
    case 'party_balances': {
      let q = sb.from('party_balances').select('party_id, name, phone, net_balance').eq('tenant_id', tenantId).neq('net_balance', 0).limit(40)
      const tx = s(a.text)
      if (tx) q = q.ilike('name', like(tx))
      const { data, error } = await q
      return error ? { error: 'no access to balances' } : data
    }
    case 'list_appointments': {
      const from = s(a.from) ?? todayLocal()
      const to = s(a.to) ?? from
      const { data, error } = await sb
        .from('appointments')
        .select('id, kind, title, starts_at, ends_at, status')
        .eq('tenant_id', tenantId)
        .gte('starts_at', localToUtc(from).toISOString())
        .lt('starts_at', localToUtc(addDays(to, 1)).toISOString())
        .order('starts_at')
      if (error) return { error: 'no access to calendar' }
      return (data ?? []).map((r) => ({ ...r, starts_local: utcToLocal(r.starts_at), ends_local: utcToLocal(r.ends_at) }))
    }
    case 'pending_approvals': {
      const [p, sl] = await Promise.all([
        sb.from('payments').select('id, direction, amount, created_at').eq('tenant_id', tenantId).eq('status', 'draft').limit(30),
        sb.from('sales').select('id, sale_price, sale_date').eq('tenant_id', tenantId).eq('status', 'draft').limit(30),
      ])
      return { payments: p.error ? 'no access' : p.data, sales: sl.error ? 'no access' : sl.data }
    }
  }
  return { error: 'unknown tool' }
}
