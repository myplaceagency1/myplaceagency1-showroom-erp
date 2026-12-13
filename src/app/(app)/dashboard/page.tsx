import { getT, tf } from '@/lib/i18n'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { Badge, Card, LinkButton, Money, PageHeader, Stat, Table, Td } from '@/components/ui'
import { saleTypeLabel } from '@/lib/labels'
import { fmtDate, fmtMoney } from '@/lib/format'
import { apptKindColor } from '@/lib/labels'
import { addDays, localToUtc, todayLocal, utcToLocal } from '@/lib/tz'

export default async function Dashboard() {
  const t = await getT()
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('dashboard')) redirect(allow('crm') ? '/crm' : '/cars')
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)

  const [stock, boxes, balances, monthSales, recent, reservations, drafts, followUps] = await Promise.all([
    supabase
      .from('car_profitability')
      .select('car_id, ownership, cost_in_stock, status')
      .eq('tenant_id', tenantId)
      .in('status', ['available', 'reserved', 'in_maintenance', 'draft']),
    supabase.from('cash_box_balances').select('balance').eq('tenant_id', tenantId),
    supabase.from('party_balances').select('net_balance').eq('tenant_id', tenantId),
    supabase.from('sales').select('id, car_id').eq('tenant_id', tenantId).eq('status', 'posted').gte('sale_date', monthStart),
    supabase
      .from('sales')
      .select('id, sale_date, sale_type, sale_price, car:cars!sales_tenant_id_car_id_fkey(make, model, model_year), customer:parties!sales_tenant_id_customer_party_id_fkey(name)')
      .eq('tenant_id', tenantId)
      .eq('status', 'posted')
      .order('sale_date', { ascending: false })
      .limit(6),
    supabase
      .from('reservations')
      .select('id, amount, expires_at, car:cars!reservations_tenant_id_car_id_fkey(id, make, model), party:parties!reservations_tenant_id_party_id_fkey(name)')
      .eq('tenant_id', tenantId)
      .eq('status', 'active')
      .order('expires_at', { ascending: true, nullsFirst: false })
      .limit(6),
    Promise.all([
      supabase.from('sales').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'draft'),
      supabase.from('payments').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'draft'),
      supabase.from('car_purchases').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'draft'),
      supabase.from('car_expenses').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'draft'),
    ]),
    supabase
      .from('leads')
      .select('id, name, phone, stage, next_follow_up, interest')
      .eq('tenant_id', tenantId)
      .not('stage', 'in', '(won,lost)')
      .lte('next_follow_up', new Date().toISOString().slice(0, 10))
      .order('next_follow_up')
      .limit(8),
  ])

  const stockRows = stock.data ?? []
  const owned = stockRows.filter((r) => r.ownership === 'owned')
  const stockValue = owned.reduce((a, r) => a + Number(r.cost_in_stock), 0)
  const cash = (boxes.data ?? []).reduce((a, r) => a + Number(r.balance), 0)
  const receivable = (balances.data ?? []).filter((r) => Number(r.net_balance) > 0).reduce((a, r) => a + Number(r.net_balance), 0)
  const payable = (balances.data ?? []).filter((r) => Number(r.net_balance) < 0).reduce((a, r) => a - Number(r.net_balance), 0)

  const soldIds = (monthSales.data ?? []).map((s) => s.car_id)
  const { data: soldProfit } = soldIds.length
    ? await supabase.from('car_profitability').select('profit').in('car_id', soldIds)
    : { data: [] }
  const monthProfit = (soldProfit ?? []).reduce((a, r) => a + Number(r.profit), 0)
  const draftCount = drafts.reduce((a, d) => a + (d.count ?? 0), 0)
  const day = todayLocal()
  const { data: todayAppts } = allow('calendar')
    ? await supabase
        .from('appointments')
        .select('id, kind, title, starts_at, status')
        .eq('tenant_id', tenantId)
        .neq('status', 'cancelled')
        .gte('starts_at', localToUtc(day).toISOString())
        .lt('starts_at', localToUtc(addDays(day, 1)).toISOString())
        .order('starts_at')
    : { data: [] }

  return (
    <>
      <PageHeader
        title={t('لوحة التحكم')}
        actions={
          allow('cars', 'create') && (
            <>
              <LinkButton href="/cars/new">{t('عربية جديدة')}</LinkButton>
              <LinkButton href="/payments/new?direction=in" variant="secondary">
                {t('قبض')}
              </LinkButton>
            </>
          )
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label={t('عربيات في المخزون')}
          value={stockRows.length}
          hint={tf(t, '{0} ملك المعرض بتكلفة {1} · {2} أمانة', owned.length, fmtMoney(stockValue), stockRows.length - owned.length)}
        />
        <Stat label={t('النقدية في الخزن والبنوك')} value={fmtMoney(cash)} />
        <Stat label={t('لينا عند الأطراف')} value={fmtMoney(receivable)} hint={tf(t, 'وعلينا للأطراف {0}', fmtMoney(payable))} />
        <Stat label={t('مبيعات الشهر')} value={monthSales.data?.length ?? 0} hint={tf(t, 'ربح العربيات المباعة {0}', fmtMoney(monthProfit))} />
      </div>

      {allow('payments', 'post') && draftCount > 0 && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          {t('فيه')} {draftCount} {t('مستند مسودة مستني ترحيل:')} {drafts[0].count ?? 0} {t('بيع،')} {drafts[1].count ?? 0} {t('قبض وصرف،')}{' '}
          {drafts[2].count ?? 0} {t('شراء،')} {drafts[3].count ?? 0} {t('مصروف.')}{' '}
          <Link href="/approvals" className="font-semibold underline">
            {t('افتح الموافقات')}
          </Link>
        </div>
      )}

      {!!todayAppts?.length && (
        <Card
          title={tf(t, 'مواعيد النهارده ({0})', todayAppts.length)}
          className="mb-6"
          actions={<Link href="/calendar" className="text-xs text-brand-700">{t('التقويم')}</Link>}
        >
          <div className="flex flex-wrap gap-2">
            {todayAppts.map((a) => (
              <Link
                key={a.id}
                href={`/calendar/${a.id}`}
                className={`rounded-lg border px-3 py-2 text-sm ${apptKindColor[a.kind] ?? apptKindColor.other} ${a.status !== 'scheduled' ? 'opacity-60' : ''}`}
              >
                <span dir="ltr" className="me-2 font-semibold tabular-nums">
                  {utcToLocal(a.starts_at).time}
                </span>
                {a.title}
              </Link>
            ))}
          </div>
        </Card>
      )}

      {!!followUps.data?.length && (
        <Card title={tf(t, 'متابعات مستحقة ({0})', followUps.data.length)} className="mb-6" actions={<Link href="/crm" className="text-xs text-brand-700">{t('إدارة العملاء')}</Link>}>
          <ul className="divide-y divide-gray-100 text-sm">
            {followUps.data.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <Link href={`/crm/${l.id}`} className="font-semibold text-brand-700">
                    {l.name}
                  </Link>
                  {l.interest && <span className="text-gray-500"> · {l.interest}</span>}
                </span>
                <span className="flex items-center gap-3">
                  {l.phone && (
                    <a href={`tel:${l.phone}`} dir="ltr" className="text-gray-600">
                      {l.phone}
                    </a>
                  )}
                  <Badge tone={l.next_follow_up < new Date().toISOString().slice(0, 10) ? 'red' : 'amber'}>{fmtDate(l.next_follow_up)}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={t('آخر المبيعات')} actions={<Link href="/sales" className="text-xs text-brand-700">{t('الكل')}</Link>}>
          <Table head={[t('التاريخ'), t('العربية'), t('العميل'), t('النوع'), t('السعر')]} empty={!recent.data?.length}>
            {(recent.data ?? []).map((s) => {
              const car = s.car as unknown as { make: string; model: string; model_year: number | null }
              return (
                <tr key={s.id}>
                  <Td>
                    <Link href={`/sales/${s.id}`} className="text-brand-700">
                      {fmtDate(s.sale_date)}
                    </Link>
                  </Td>
                  <Td>
                    {car.make} {car.model} {car.model_year ?? ''}
                  </Td>
                  <Td>{(s.customer as unknown as { name: string }).name}</Td>
                  <Td>{t(saleTypeLabel[s.sale_type])}</Td>
                  <Td>
                    <Money v={s.sale_price} />
                  </Td>
                </tr>
              )
            })}
          </Table>
        </Card>
        <Card title={t('الحجوزات النشطة')}>
          <Table head={[t('العربية'), t('العميل'), t('العربون'), t('لحد')]} empty={!reservations.data?.length}>
            {(reservations.data ?? []).map((r) => {
              const car = r.car as unknown as { id: string; make: string; model: string }
              const expired = r.expires_at && r.expires_at < new Date().toISOString()
              return (
                <tr key={r.id}>
                  <Td>
                    <Link href={`/cars/${car.id}`} className="text-brand-700">
                      {car.make} {car.model}
                    </Link>
                  </Td>
                  <Td>{(r.party as unknown as { name: string }).name}</Td>
                  <Td>
                    <Money v={r.amount} />
                  </Td>
                  <Td>{expired ? <Badge tone="red">{t('انتهى')} {fmtDate(r.expires_at)}</Badge> : fmtDate(r.expires_at)}</Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      </div>
    </>
  )
}
