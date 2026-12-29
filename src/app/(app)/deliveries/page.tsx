import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Flash, PageHeader, Table, Td, type SP } from '@/components/ui'
import { fmtDate } from '@/lib/format'

type Row = { id: string; sale_date: string; car: { make: string; model: string; model_year: number | null; vin: string } | null; customer: { name: string } | null; delivery: { delivered_on: string } | { delivered_on: string }[] | null }

export default async function Deliveries({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('sales')) redirect('/dashboard')
  const { data } = await supabase
    .from('sales')
    .select('id, sale_date, car:cars!sales_tenant_id_car_id_fkey(make, model, model_year, vin), customer:parties!sales_tenant_id_customer_party_id_fkey(name), delivery:sale_deliveries(delivered_on)')
    .eq('tenant_id', tenantId).eq('status', 'posted').order('sale_date', { ascending: false }).limit(500)
  const rows = ((data ?? []) as unknown as Row[]).map((r) => ({ ...r, on: (Array.isArray(r.delivery) ? r.delivery[0] : r.delivery)?.delivered_on ?? null }))
  const table = (list: typeof rows, done: boolean) => (
    <Table head={[t('تاريخ البيع'), t('العربية'), t('العميل'), done ? t('تاريخ التسليم') : '', '']} empty={!list.length}>
      {list.map((r) => (
        <tr key={r.id}>
          <Td>{fmtDate(r.sale_date)}</Td>
          <Td>
            <Link href={`/sales/${r.id}`} className="font-semibold text-brand-700">{r.car?.make} {r.car?.model} {r.car?.model_year ?? ''}</Link>
            <div className="font-mono text-xs text-gray-500">{r.car?.vin}</div>
          </Td>
          <Td>{r.customer?.name}</Td>
          <Td>{done ? fmtDate(r.on) : ''}</Td>
          <Td><Link href={`/sales/${r.id}/delivery`} className="font-semibold text-brand-700">{done ? t('عرض المحضر') : t('سجل التسليم')}</Link></Td>
        </tr>
      ))}
    </Table>
  )
  return (
    <>
      <PageHeader title={t('تسليم العربيات')} subtitle={t('العربيات المباعة: اللي لسه ما اتسلمتش، ومحاضر اللي اتسلم')} />
      <Flash sp={sp} />
      <Card title={t('مستنية التسليم')} className="mb-6">{table(rows.filter((r) => !r.on), false)}</Card>
      <Card title={t('اتسلمت')}>{table(rows.filter((r) => r.on), true)}</Card>
    </>
  )
}
