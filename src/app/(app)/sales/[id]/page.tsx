import Link from 'next/link'
import { notFound } from 'next/navigation'
import { can, getContext } from '@/lib/context'
import { Badge, Card, Field, Flash, LinkButton, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { docStatusLabel, docStatusTone, methodLabel, saleTypeLabel } from '@/lib/labels'
import { fmtDate, fmtMoney } from '@/lib/format'
import { cancelSale, deleteDraftSale, postSale } from '../actions'

export default async function SalePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params
  const sp = await searchParams
  const { supabase, tenantId, role } = await getContext()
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

  const hid = <input type="hidden" name="sale_id" value={id} />
  const customerShare = Number(s.sale_price) - Number(s.financed_amount)

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            بيع {car.make} {car.model} {car.model_year ?? ''}
            <Badge tone={docStatusTone[s.status]}>{docStatusLabel[s.status]}</Badge>
          </span>
        }
        subtitle={
          <>
            {fmtDate(s.sale_date)} · {saleTypeLabel[s.sale_type]} ·{' '}
            <Link href={`/cars/${car.id}`} className="text-brand-700">
              شاسيه {car.vin}
            </Link>
          </>
        }
        actions={
          <>
            {s.status === 'posted' && Number(custBal?.net_balance) > 0 && (
              <LinkButton href={`/payments/new?party=${customer.id}&direction=in&sale=${id}`}>تحصيل من العميل</LinkButton>
            )}
            {s.status === 'posted' && financier && Number(finBal?.net_balance) > 0 && (
              <LinkButton href={`/payments/new?party=${financier.id}&direction=in&sale=${id}`} variant="secondary">
                استلام صرف التمويل
              </LinkButton>
            )}
          </>
        }
      />
      <Flash sp={sp} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="تفاصيل البيع">
          <dl className="grid grid-cols-2 gap-y-3 text-sm">
            <dt className="text-gray-500">العميل</dt>
            <dd>
              <Link href={`/parties/${customer.id}`} className="text-brand-700">
                {customer.name}
              </Link>
            </dd>
            <dt className="text-gray-500">سعر البيع</dt>
            <dd className="font-semibold">
              <Money v={s.sale_price} />
            </dd>
            {financier && (
              <>
                <dt className="text-gray-500">جهة التمويل</dt>
                <dd>
                  <Link href={`/parties/${financier.id}`} className="text-brand-700">
                    {financier.name}
                  </Link>
                </dd>
                <dt className="text-gray-500">المبلغ الممول</dt>
                <dd>
                  <Money v={s.financed_amount} />
                </dd>
                <dt className="text-gray-500">نصيب العميل</dt>
                <dd>
                  <Money v={customerShare} />
                </dd>
                <dt className="text-gray-500">عمولة التمويل</dt>
                <dd>
                  <Money v={s.financier_commission} />
                </dd>
              </>
            )}
            {broker && (
              <>
                <dt className="text-gray-500">السمسار</dt>
                <dd>
                  {broker.name} (<Money v={s.broker_commission} />)
                </dd>
              </>
            )}
            {car.ownership === 'consignment' && (
              <>
                <dt className="text-gray-500">مستحق صاحب الأمانة</dt>
                <dd>
                  <Money v={car.consignment_net_price} />
                </dd>
              </>
            )}
            {s.status === 'posted' && (
              <>
                <dt className="text-gray-500">ربح العربية</dt>
                <dd className="font-semibold">{fmtMoney(prof?.profit)}</dd>
              </>
            )}
          </dl>
          {s.notes && <p className="mt-4 text-sm text-gray-600">{s.notes}</p>}
        </Card>

        <Card title="الموقف">
          <dl className="grid grid-cols-2 gap-y-3 text-sm">
            <dt className="text-gray-500">رصيد العميل</dt>
            <dd className="font-semibold">
              <Money v={custBal?.net_balance} />
            </dd>
            {financier && (
              <>
                <dt className="text-gray-500">رصيد جهة التمويل</dt>
                <dd className="font-semibold">
                  <Money v={finBal?.net_balance} />
                </dd>
              </>
            )}
          </dl>
          <p className="mt-3 text-xs text-gray-500">الرصيد الموجب يعني فيه مبلغ لسه ما اتحصلش.</p>

          {s.status === 'draft' && can.post(role) && (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-gray-100 pt-5">
              <form action={postSale}>
                {hid}
                <SubmitButton>ترحيل البيع</SubmitButton>
              </form>
              <form action={deleteDraftSale}>
                {hid}
                <SubmitButton variant="danger" confirm="تمسح المسودة؟">
                  مسح المسودة
                </SubmitButton>
              </form>
            </div>
          )}
          {s.status === 'posted' && can.post(role) && (
            <form action={cancelSale} className="mt-5 space-y-3 border-t border-gray-100 pt-5">
              {hid}
              <Field label="إلغاء البيع" hint="بيتعمل قيد عكسي، والعربية بترجع متاحة. المبالغ المحصلة بتفضل رصيد للعميل.">
                <input name="reason" placeholder="سبب الإلغاء" required className={inputCls} />
              </Field>
              <SubmitButton variant="danger" confirm="متأكد إنك عايز تلغي البيع؟">
                إلغاء البيع
              </SubmitButton>
            </form>
          )}
        </Card>
      </div>

      <Card title="المبالغ المحصلة على البيع ده" className="mt-6">
        <Table head={['التاريخ', 'من', 'المبلغ', 'الطريقة', 'الخزنة', 'الحالة']} empty={!pays?.length}>
          {(pays ?? []).map((p) => (
            <tr key={p.id}>
              <Td>{fmtDate(p.payment_date)}</Td>
              <Td>{p.party_id === customer.id ? customer.name : financier?.name}</Td>
              <Td>
                <Money v={p.amount} />
              </Td>
              <Td>{methodLabel[p.method]}</Td>
              <Td>{(p.box as { name: string }).name}</Td>
              <Td>
                <Badge tone={docStatusTone[p.status]}>{docStatusLabel[p.status]}</Badge>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
