import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, Money, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { docStatusLabel, docStatusTone } from '@/lib/labels'
import { fmtDate, fmtMoney } from '@/lib/format'
import { isDay, monthStart, todayLocal } from '@/lib/tz'

type Row = {
  id: string; purchase_date: string; price: number; status: string; seller_party_id: string
  seller: { name: string } | null
  car: { id: string; make: string; model: string; model_year: number | null; vin: string } | null
}

export default async function Purchases({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('purchases')) redirect('/dashboard')
  const from = isDay(sp.from) ? sp.from : monthStart(todayLocal())
  const to = isDay(sp.to) ? sp.to : todayLocal()
  let q = supabase
    .from('car_purchases')
    .select('id, purchase_date, price, status, seller_party_id, seller:parties!car_purchases_tenant_id_seller_party_id_fkey(name), car:cars!car_purchases_tenant_id_car_id_fkey(id, make, model, model_year, vin)')
    .eq('tenant_id', tenantId).gte('purchase_date', from).lte('purchase_date', to)
    .order('purchase_date', { ascending: false }).limit(500)
  if (sp.status && sp.status in docStatusLabel) q = q.eq('status', sp.status)
  const { data } = await q
  const rows = (data ?? []) as unknown as Row[]
  const sellers = [...new Set(rows.map((r) => r.seller_party_id))]
  const { data: bal } = sellers.length ? await supabase.from('party_balances').select('party_id, net_balance').in('party_id', sellers) : { data: [] }
  const owed = new Map((bal ?? []).map((b) => [b.party_id as string, Math.max(0, -Number(b.net_balance))]))
  const posted = rows.filter((r) => r.status === 'posted')

  return (
    <>
      <PageHeader title={t('مشتريات السيارات')} subtitle={t('كل العربيات اللي المعرض اشتراها، والمتبقي لأصحابها')} actions={allow('cars', 'create') && <LinkButton href="/cars/new">{t('شراء عربية جديدة')}</LinkButton>} />
      <Flash sp={sp} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label={t('إجمالي المشتريات المرحّلة')} value={fmtMoney(posted.reduce((a, r) => a + Number(r.price), 0))} />
        <Stat label={t('المتبقي لأصحابها')} value={fmtMoney([...owed.values()].reduce((a, b) => a + b, 0))} hint={t('صافي حساب البائعين في الفترة')} />
        <Stat label={t('مشتريات مستنية ترحيل')} value={rows.filter((r) => r.status === 'draft').length} />
      </div>
      <Card>
        <form className="mb-4 flex flex-wrap items-center gap-2">
          <input type="date" name="from" defaultValue={from} aria-label={t('من')} className={`${inputCls} max-w-[10rem]`} />
          <input type="date" name="to" defaultValue={to} aria-label={t('لحد')} className={`${inputCls} max-w-[10rem]`} />
          <select name="status" defaultValue={sp.status ?? ''} aria-label={t('الحالة')} className={`${inputCls} max-w-[10rem]`}>
            <option value="">{t('كل الحالات')}</option>
            {Object.entries(tm(t, docStatusLabel)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <button className="min-h-10 rounded-lg border border-gray-300 px-4 text-sm">{t('عرض')}</button>
        </form>
        <Table head={[t('التاريخ'), t('العربية'), t('البائع'), t('السعر'), t('الحالة'), t('المتبقي للبائع'), '']} empty={!rows.length}>
          {rows.map((r) => (
            <tr key={r.id}>
              <Td>{fmtDate(r.purchase_date)}</Td>
              <Td>
                {r.car && <Link href={`/cars/${r.car.id}`} className="font-semibold text-brand-700">{r.car.make} {r.car.model} {r.car.model_year ?? ''}</Link>}
                <div className="font-mono text-xs text-gray-500">{r.car?.vin}</div>
              </Td>
              <Td><Link href={`/parties/${r.seller_party_id}`} className="text-brand-700">{r.seller?.name}</Link></Td>
              <Td><Money v={r.price} /></Td>
              <Td><Badge tone={docStatusTone[r.status]}>{t(docStatusLabel[r.status])}</Badge></Td>
              <Td><Money v={owed.get(r.seller_party_id) ?? 0} /></Td>
              <Td>
                {(owed.get(r.seller_party_id) ?? 0) > 0 && allow('payments', 'create') && (
                  <Link href={`/payments/new?party=${r.seller_party_id}&direction=out`} className="text-sm font-semibold text-brand-700">{t('دفع له')}</Link>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
