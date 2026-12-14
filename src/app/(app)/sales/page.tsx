import { getT } from '@/lib/i18n'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { docStatusLabel, docStatusTone, saleTypeLabel } from '@/lib/labels'
import { fmtDate } from '@/lib/format'

export default async function SalesPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  let q = supabase
    .from('sales')
    .select('id, sale_date, sale_type, sale_price, status, car:cars!sales_tenant_id_car_id_fkey(id, make, model, model_year, vin), customer:parties!sales_tenant_id_customer_party_id_fkey(name), financier:parties!sales_tenant_id_financier_party_id_fkey(name)')
    .eq('tenant_id', tenantId)
    .order('sale_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(300)
  if (sp.status) q = q.eq('status', sp.status)
  if (sp.from) q = q.gte('sale_date', sp.from)
  if (sp.to) q = q.lte('sale_date', sp.to)
  const { data: sales } = await q
  const total = (sales ?? []).filter((s) => s.status === 'posted').reduce((a, s) => a + Number(s.sale_price), 0)

  return (
    <>
      <PageHeader
        title={t('فواتير المبيعات')}
        subtitle={<>{t('إجمالي المرحّل في الفترة:')} <Money v={total} className="font-semibold" /></>}
        actions={allow('sales', 'create') && <LinkButton href="/sales/new">{t('+ فاتورة بيع جديدة')}</LinkButton>}
      />
      <Flash sp={sp} />
      <Card>
        <form className="mb-4 flex flex-wrap items-end gap-2">
          <select name="status" defaultValue={sp.status ?? ''} className={`${inputCls} max-w-[10rem]`}>
            <option value="">{t('كل الحالات')}</option>
            <option value="draft">{t('مسودة')}</option>
            <option value="posted">{t('مرحّل')}</option>
            <option value="cancelled">{t('ملغي')}</option>
          </select>
          <input type="date" name="from" defaultValue={sp.from} className={`${inputCls} max-w-[10rem]`} />
          <input type="date" name="to" defaultValue={sp.to} className={`${inputCls} max-w-[10rem]`} />
          <button className="rounded-lg border border-gray-300 px-4 py-2 text-sm">{t('عرض')}</button>
        </form>
        <p className="mb-3 text-sm text-gray-500">{t('تقدر تعمل فاتورة من زرار «فاتورة بيع جديدة»، أو من صفحة العربية نفسها.')}</p>
        <Table head={[t('التاريخ'), t('العربية'), t('العميل'), t('النوع'), t('السعر'), t('الحالة')]} empty={!sales?.length}>
          {(sales ?? []).map((s) => {
            const car = s.car as unknown as { make: string; model: string; model_year: number | null; vin: string }
            const fin = s.financier as unknown as { name: string } | null
            return (
              <tr key={s.id} className="hover:bg-gray-50">
                <Td>
                  <Link href={`/sales/${s.id}`} className="font-semibold text-brand-700">
                    {fmtDate(s.sale_date)}
                  </Link>
                </Td>
                <Td>
                  {car.make} {car.model} {car.model_year ?? ''}
                  <div className="font-mono text-xs text-gray-500">{car.vin}</div>
                </Td>
                <Td>{(s.customer as unknown as { name: string }).name}</Td>
                <Td>
                  {t(saleTypeLabel[s.sale_type])}
                  {fin && <div className="text-xs text-gray-500">{fin.name}</div>}
                </Td>
                <Td>
                  <Money v={s.sale_price} />
                </Td>
                <Td>
                  <Badge tone={docStatusTone[s.status]}>{t(docStatusLabel[s.status])}</Badge>
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
