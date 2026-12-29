import { getT } from '@/lib/i18n'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getContext } from '@/lib/context'
import { Badge, Card, Field, Flash, LinkButton, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { NavIcon } from '@/components/nav-icon'
import { docStatusLabel, docStatusTone, methodLabel, saleTypeLabel } from '@/lib/labels'
import { fmtDate, fmtMoney } from '@/lib/format'
import { InstallmentsCard } from '@/components/installments-card'
import type { InstallmentRow } from '@/lib/installments'
import { cancelSale, deleteDraftSale, postSale } from '../actions'

export default async function SalePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const t = await getT()
  const { id } = await params
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  const { data: s } = await supabase
    .from('sales')
    .select(
      '*, car:cars!sales_tenant_id_car_id_fkey(id, make, model, model_year, vin, ownership, consignment_net_price), customer:parties!sales_tenant_id_customer_party_id_fkey(id, name, phone), financier:parties!sales_tenant_id_financier_party_id_fkey(id, name), broker:parties!sales_tenant_id_broker_party_id_fkey(id, name)',
    )
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .single()
  if (!s) notFound()
  const car = s.car as { id: string; make: string; model: string; model_year: number | null; vin: string; ownership: string; consignment_net_price: number | null }
  const customer = s.customer as { id: string; name: string; phone: string | null }
  const financier = s.financier as { id: string; name: string } | null
  const broker = s.broker as { id: string; name: string } | null

  const [{ data: pays }, { data: custBal }, { data: finBal }, { data: prof }] = await Promise.all([
    supabase.from('payments').select('*, box:cash_boxes!payments_tenant_id_cash_box_id_fkey(name)').eq('sale_id', id).order('payment_date'),
    supabase.from('party_balances').select('net_balance').eq('party_id', customer.id).single(),
    financier
      ? supabase.from('party_balances').select('net_balance').eq('party_id', financier.id).single()
      : Promise.resolve({ data: null }),
    supabase.from('car_profitability').select('profit').eq('car_id', car.id).single(),
  ])

  const { data: trade } = await supabase.from('sale_trade_ins').select('make, model, model_year, vin, value, car_id').eq('sale_id', id).maybeSingle()
  const [{ data: plan }, { data: inst }] =
    s.sale_type === 'installment'
      ? await Promise.all([
          supabase.from('installment_plans').select('*, changes:installment_changes(id, delta, reason, created_at)').eq('sale_id', id).maybeSingle(),
          supabase.rpc('installment_rows', { p_tenant: tenantId, p_sale: id }),
        ])
      : [{ data: null }, { data: null }]
  const hid = <input type="hidden" name="sale_id" value={id} />
  const customerShare = Number(s.sale_price) - Number(s.financed_amount)

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {t('بيع')} {car.make} {car.model} {car.model_year ?? ''}
            <Badge tone={docStatusTone[s.status]}>{t(docStatusLabel[s.status])}</Badge>
          </span>
        }
        subtitle={
          <>
            {fmtDate(s.sale_date)} · {t(saleTypeLabel[s.sale_type])} ·{' '}
            <Link href={`/cars/${car.id}`} className="text-brand-700">
              {t('شاسيه')} {car.vin}
            </Link>
          </>
        }
        actions={
          <>
            <LinkButton href={`/sales/${id}/contract`} variant="secondary">
              {t('عقد البيع')}
            </LinkButton>
            {s.status === 'posted' && (
              <LinkButton href={`/sales/${id}/delivery`} variant="secondary">
                {t('محضر التسليم')}
              </LinkButton>
            )}
            <LinkButton href={`/sales/${id}/invoice`} variant="secondary">
              <NavIcon name="print" className="me-2 h-4 w-4" />
              {t('طباعة الفاتورة')}
            </LinkButton>
            {s.status === 'posted' && Number(custBal?.net_balance) > 0 && (
              <LinkButton href={`/payments/new?party=${customer.id}&direction=in&sale=${id}`}>{t('تحصيل من العميل')}</LinkButton>
            )}
            {s.status === 'posted' && financier && Number(finBal?.net_balance) > 0 && (
              <LinkButton href={`/payments/new?party=${financier.id}&direction=in&sale=${id}`} variant="secondary">
                {t('استلام صرف التمويل')}
              </LinkButton>
            )}
          </>
        }
      />
      <Flash sp={sp} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={t('تفاصيل البيع')}>
          <dl className="grid grid-cols-2 gap-y-3 text-sm">
            <dt className="text-gray-500">{t('العميل')}</dt>
            <dd>
              <Link href={`/parties/${customer.id}`} className="text-brand-700">
                {customer.name}
              </Link>
            </dd>
            <dt className="text-gray-500">{t('سعر البيع')}</dt>
            <dd className="font-semibold">
              <Money v={s.sale_price} />
            </dd>
            {trade && (
              <>
                <dt className="text-gray-500">{t('عربية البدل')}</dt>
                <dd>
                  {trade.car_id ? (
                    <Link href={`/cars/${trade.car_id}`} className="text-brand-700">
                      {trade.make} {trade.model} {trade.model_year ?? ''}
                    </Link>
                  ) : (
                    <>{trade.make} {trade.model} {trade.model_year ?? ''}</>
                  )}{' '}
                  (<Money v={trade.value} />)
                </dd>
              </>
            )}
            {financier && (
              <>
                <dt className="text-gray-500">{t('جهة التمويل')}</dt>
                <dd>
                  <Link href={`/parties/${financier.id}`} className="text-brand-700">
                    {financier.name}
                  </Link>
                </dd>
                <dt className="text-gray-500">{t('المبلغ الممول')}</dt>
                <dd>
                  <Money v={s.financed_amount} />
                </dd>
                <dt className="text-gray-500">{t('نصيب العميل')}</dt>
                <dd>
                  <Money v={customerShare} />
                </dd>
                <dt className="text-gray-500">{t('عمولة التمويل')}</dt>
                <dd>
                  <Money v={s.financier_commission} />
                </dd>
              </>
            )}
            {broker && (
              <>
                <dt className="text-gray-500">{t('السمسار')}</dt>
                <dd>
                  {broker.name} (<Money v={s.broker_commission} />)
                </dd>
              </>
            )}
            {car.ownership === 'consignment' && (
              <>
                <dt className="text-gray-500">{t('مستحق صاحب الأمانة')}</dt>
                <dd>
                  <Money v={car.consignment_net_price} />
                </dd>
              </>
            )}
            {s.status === 'posted' && (
              <>
                <dt className="text-gray-500">{t('ربح العربية')}</dt>
                <dd className="font-semibold">{fmtMoney(prof?.profit)}</dd>
              </>
            )}
          </dl>
          {s.notes && <p className="mt-4 text-sm text-gray-600">{s.notes}</p>}
        </Card>

        <Card title={t('الموقف')}>
          <dl className="grid grid-cols-2 gap-y-3 text-sm">
            <dt className="text-gray-500">{t('رصيد العميل')}</dt>
            <dd className="font-semibold">
              <Money v={custBal?.net_balance} />
            </dd>
            {financier && (
              <>
                <dt className="text-gray-500">{t('رصيد جهة التمويل')}</dt>
                <dd className="font-semibold">
                  <Money v={finBal?.net_balance} />
                </dd>
              </>
            )}
          </dl>
          <p className="mt-3 text-xs text-gray-500">{t('الرصيد الموجب يعني فيه مبلغ لسه ما اتحصلش.')}</p>

          {s.status === 'draft' && allow('sales', 'post') && (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-gray-100 pt-5">
              <form action={postSale}>
                {hid}
                <SubmitButton>{t('ترحيل البيع')}</SubmitButton>
              </form>
              <form action={deleteDraftSale}>
                {hid}
                <SubmitButton variant="danger" confirm={t('تمسح المسودة؟')}>
                  {t('مسح المسودة')}
                </SubmitButton>
              </form>
            </div>
          )}
          {s.status === 'posted' && allow('sales', 'post') && (
            <form action={cancelSale} className="mt-5 space-y-3 border-t border-gray-100 pt-5">
              {hid}
              <Field label={t('إلغاء البيع')} hint={t('بيتعمل قيد عكسي، والعربية بترجع متاحة. المبالغ المحصلة بتفضل رصيد للعميل.')}>
                <input name="reason" placeholder={t('سبب الإلغاء')} required className={inputCls} />
              </Field>
              <SubmitButton variant="danger" confirm={t('متأكد إنك عايز تلغي البيع؟')}>
                {t('إلغاء البيع')}
              </SubmitButton>
            </form>
          )}
        </Card>
      </div>

      {plan && (
        <InstallmentsCard plan={plan} rows={(inst ?? []) as InstallmentRow[]} changes={plan.changes ?? []} posted={s.status === 'posted'} canCollect={allow('payments', 'create')} canPost={allow('payments', 'post')} />
      )}

      <Card title={t('المبالغ المحصلة على البيع ده')} className="mt-6">
        <Table head={[t('التاريخ'), t('من'), t('المبلغ'), t('الطريقة'), t('الخزنة'), t('الحالة'), '']} empty={!pays?.length}>
          {(pays ?? []).map((p) => (
            <tr key={p.id}>
              <Td>{fmtDate(p.payment_date)}</Td>
              <Td>{p.party_id === customer.id ? customer.name : financier?.name}</Td>
              <Td>
                <Money v={p.amount} />
              </Td>
              <Td>{t(methodLabel[p.method])}</Td>
              <Td>{(p.box as { name: string }).name}</Td>
              <Td>
                <Badge tone={docStatusTone[p.status]}>{t(docStatusLabel[p.status])}</Badge>
              </Td>
              <Td>
                {p.direction === 'in' && p.status === 'posted' && (
                  <Link href={`/payments/${p.id}/receipt`} className="text-xs font-semibold text-brand-700">
                    {t('إيصال')}
                  </Link>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
