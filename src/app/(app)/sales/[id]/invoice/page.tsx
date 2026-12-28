import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Money } from '@/components/ui'
import { PrintButton } from '@/components/print-button'
import { fmtDate } from '@/lib/format'
import { methodLabel, saleTypeLabel } from '@/lib/labels'

/** فاتورة بيع جاهزة للطباعة */
export default async function SaleInvoice({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT()
  const { id } = await params
  const { supabase, tenantId } = await getContext()
  const [{ data: s }, { data: tenant }] = await Promise.all([
    supabase
      .from('sales')
      .select(
        '*, car:cars!sales_tenant_id_car_id_fkey(make, model, trim, model_year, vin, engine_no, plate_no, color, mileage_km, condition), customer:parties!sales_tenant_id_customer_party_id_fkey(name, phone, national_id, address), financier:parties!sales_tenant_id_financier_party_id_fkey(name)',
      )
      .eq('id', id)
      .eq('tenant_id', tenantId)
      .single(),
    supabase.from('tenants').select('name, commercial_register, tax_card').eq('id', tenantId).single(),
  ])
  if (!s) notFound()
  const { data: pays } = await supabase.from('payments').select('amount, method, payment_date, direction, status').eq('sale_id', id).eq('status', 'posted').order('payment_date')
  const { data: trade } = await supabase.from('sale_trade_ins').select('make, model, model_year, vin, value').eq('sale_id', id).maybeSingle()
  const { data: inst } = s.sale_type === 'installment' ? await supabase.rpc('installment_rows', { p_tenant: tenantId, p_sale: id }) : { data: null }
  const isum = (k: 'amount' | 'paid' | 'remaining') => ((inst ?? []) as { amount: number; paid: number; remaining: number }[]).reduce((a, r) => a + Number(r[k]), 0)
  const { data: plan } = inst ? await supabase.from('installment_plans').select('markup').eq('sale_id', id).maybeSingle() : { data: null }
  type Car = { make: string; model: string; trim: string | null; model_year: number | null; vin: string | null; engine_no: string | null; plate_no: string | null; color: string | null; mileage_km: number | null; condition: string }
  const car = s.car as Car
  const customer = s.customer as { name: string; phone: string | null; national_id?: string | null; address?: string | null }
  const financier = s.financier as { name: string } | null
  const paid = (pays ?? []).filter((p) => p.direction === 'in').reduce((a, p) => a + Number(p.amount), 0)
  const customerShare = Number(s.sale_price) - Number(s.financed_amount ?? 0)
  const no = String(id).slice(0, 8).toUpperCase()
  const row = (k: string, v: React.ReactNode) =>
    v ? (
      <tr>
        <td className="w-40 border border-gray-300 bg-gray-50 px-3 py-2 font-medium">{t(k)}</td>
        <td className="border border-gray-300 px-3 py-2">{v}</td>
      </tr>
    ) : null

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex justify-between print:hidden">
        <Link href={`/sales/${id}`} className="text-sm text-brand-700">
          ← {t('رجوع للبيعة')}
        </Link>
        <PrintButton label="طباعة الفاتورة" />
      </div>
      <div className="rounded-xl border border-gray-300 bg-white p-8 text-gray-900 print:border-0 print:p-0">
        <div className="flex items-start justify-between border-b-2 border-gray-800 pb-4">
          <div>
            <h1 className="text-2xl font-extrabold">{tenant?.name}</h1>
            <div className="mt-1 space-y-0.5 text-xs text-gray-600">
              {tenant?.commercial_register && <div>{t('سجل تجاري')}: {tenant.commercial_register}</div>}
              {tenant?.tax_card && <div>{t('بطاقة ضريبية')}: {tenant.tax_card}</div>}
            </div>
          </div>
          <div className="text-end">
            <div className="text-xl font-bold">{t('فاتورة بيع سيارة')}</div>
            <div className="mt-1 text-sm">
              {t('رقم')}: <span dir="ltr">{no}</span>
            </div>
            <div className="text-sm">
              {t('التاريخ')}: {fmtDate(s.sale_date)}
            </div>
            {s.status !== 'posted' && <div className="mt-1 text-xs font-bold text-red-700">{t('مسودة — لم تُعتمد بعد')}</div>}
          </div>
        </div>

        <h2 className="mt-6 mb-2 font-bold">{t('بيانات المشتري')}</h2>
        <table className="w-full border-collapse text-sm">
          <tbody>
            {row('الاسم', customer.name)}
            {row('التليفون', customer.phone && <span dir="ltr">{customer.phone}</span>)}
            {row('الرقم القومي', customer.national_id)}
            {row('العنوان', customer.address)}
          </tbody>
        </table>

        <h2 className="mt-6 mb-2 font-bold">{t('بيانات السيارة')}</h2>
        <table className="w-full border-collapse text-sm">
          <tbody>
            {row('السيارة', `${car.make} ${car.model} ${car.trim ?? ''} ${car.model_year ?? ''}`)}
            {row('الحالة', t(car.condition === 'new' ? 'زيرو' : 'مستعملة'))}
            {row('اللون', car.color)}
            {row('رقم الشاسيه', car.vin && <span dir="ltr">{car.vin}</span>)}
            {row('رقم الموتور', car.engine_no && <span dir="ltr">{car.engine_no}</span>)}
            {row('رقم اللوحة', car.plate_no)}
            {row('العداد', car.mileage_km != null ? `${car.mileage_km.toLocaleString('en-US')} ${t('كم')}` : null)}
          </tbody>
        </table>

        <h2 className="mt-6 mb-2 font-bold">{t('الحساب')}</h2>
        <table className="w-full border-collapse text-sm">
          <tbody>
            {row('طريقة البيع', t(saleTypeLabel[s.sale_type]))}
            {row('سعر البيع', <Money v={s.sale_price} className="font-bold" />)}
            {financier && row('جهة التمويل', financier.name)}
            {Number(s.financed_amount) > 0 && row('مبلغ التمويل', <Money v={s.financed_amount} />)}
            {Number(s.financed_amount) > 0 && row('المطلوب من العميل', <Money v={customerShare} />)}
            {trade && row('عربية البدل', <>{trade.make} {trade.model} {trade.model_year ?? ''} · <span dir="ltr">{trade.vin}</span></>)}
            {trade && row('قيمة البدل', <Money v={trade.value} />)}
            {plan && Number(plan.markup) > 0 && row('زيادة التقسيط', <Money v={plan.markup} />)}
            {plan && row('إجمالي المقدم والأقساط', <Money v={isum('amount')} />)}
            {row('المدفوع', <Money v={plan ? isum('paid') : paid} />)}
            {!plan && customerShare - Number(trade?.value ?? 0) - paid < 0 && row('رصيد للعميل', <Money v={paid + Number(trade?.value ?? 0) - customerShare} className="font-bold" />)}
            {row('المتبقي على العميل', <Money v={plan ? isum('remaining') : Math.max(0, customerShare - Number(trade?.value ?? 0) - paid)} className="font-bold" />)}
          </tbody>
        </table>

        {!!pays?.length && (
          <>
            <h2 className="mt-6 mb-2 font-bold">{t('الدفعات')}</h2>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-gray-50">
                  {['التاريخ', 'طريقة الدفع', 'المبلغ'].map((h) => (
                    <th key={h} className="border border-gray-300 px-3 py-2 text-start">
                      {t(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pays.map((p, i) => (
                  <tr key={i}>
                    <td className="border border-gray-300 px-3 py-2">{fmtDate(p.payment_date)}</td>
                    <td className="border border-gray-300 px-3 py-2">{t(methodLabel[p.method] ?? p.method)}</td>
                    <td className="border border-gray-300 px-3 py-2">
                      <Money v={p.amount} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {s.notes && <p className="mt-6 text-sm">{s.notes}</p>}

        <div className="mt-16 grid grid-cols-2 gap-10 text-center text-sm">
          <div>
            <div className="border-t border-gray-500 pt-2">{t('توقيع المشتري')}</div>
          </div>
          <div>
            <div className="border-t border-gray-500 pt-2">{t('توقيع وختم المعرض')}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
