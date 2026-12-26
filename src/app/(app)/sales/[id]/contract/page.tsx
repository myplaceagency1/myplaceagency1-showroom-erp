import { notFound } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Money } from '@/components/ui'
import { DocSheet, Rows } from '@/components/doc-sheet'

/** عقد بيع سيارة: نموذج يتراجع مع محامي قبل الاعتماد */
export default async function SaleContract({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT()
  const { id } = await params
  const { supabase, tenantId } = await getContext()
  const [{ data: s }, { data: tenant }, { data: trade }] = await Promise.all([
    supabase
      .from('sales')
      .select('*, car:cars!sales_tenant_id_car_id_fkey(make, model, trim, model_year, vin, engine_no, plate_no, color, mileage_km), customer:parties!sales_tenant_id_customer_party_id_fkey(name, phone, national_id, address), financier:parties!sales_tenant_id_financier_party_id_fkey(name)')
      .eq('id', id)
      .eq('tenant_id', tenantId)
      .single(),
    supabase.from('tenants').select('name, commercial_register, tax_card').eq('id', tenantId).single(),
    supabase.from('sale_trade_ins').select('make, model, model_year, vin, plate_no, value').eq('sale_id', id).maybeSingle(),
  ])
  if (!s) notFound()
  const car = s.car as { make: string; model: string; trim: string | null; model_year: number | null; vin: string | null; engine_no: string | null; plate_no: string | null; color: string | null; mileage_km: number | null }
  const buyer = s.customer as { name: string; phone: string | null; national_id: string | null; address: string | null }
  const financier = s.financier as { name: string } | null
  const clauses = [
    'أقر المشتري إنه عاين السيارة المعاينة التامة النافية للجهالة وقبلها بحالتها.',
    'يقر البائع بإن السيارة خالية من أي حظر بيع أو رهن غير المذكور في العقد ده.',
    'المخالفات والرسوم المستحقة على السيارة قبل تاريخ العقد على البائع، واللي بعده على المشتري.',
    'المشتري مسؤول عن أي استخدام للسيارة من وقت استلامها.',
    'يلتزم الطرفان بإتمام إجراءات نقل الملكية أو التوكيل لدى الجهة المختصة.',
  ]

  return (
    <DocSheet tenant={tenant} title="عقد بيع سيارة" no={String(id).slice(0, 8).toUpperCase()} date={s.sale_date} back={`/sales/${id}`} sign={['توقيع المشتري', 'توقيع وختم البائع', 'شاهد']}>
      <p className="mt-5 text-sm">{t('إنه في التاريخ الموضح اتفق كل من الطرف الأول (البائع) والطرف التاني (المشتري) على الآتي:')}</p>
      <h2 className="mt-4 font-bold">{t('الأطراف')}</h2>
      <Rows rows={[['البائع', tenant?.name], ['المشتري', buyer.name], ['الرقم القومي', buyer.national_id], ['العنوان', buyer.address], ['التليفون', buyer.phone && <span dir="ltr">{buyer.phone}</span>]]} />
      <h2 className="mt-5 font-bold">{t('بيانات السيارة')}</h2>
      <Rows rows={[['السيارة', `${car.make} ${car.model} ${car.trim ?? ''} ${car.model_year ?? ''}`], ['اللون', car.color], ['رقم الشاسيه', car.vin && <span dir="ltr">{car.vin}</span>], ['رقم الموتور', car.engine_no && <span dir="ltr">{car.engine_no}</span>], ['رقم اللوحة', car.plate_no], ['العداد', car.mileage_km != null ? `${car.mileage_km.toLocaleString('en-US')} ${t('كم')}` : null]]} />
      <h2 className="mt-5 font-bold">{t('الثمن وطريقة السداد')}</h2>
      <Rows rows={[['سعر البيع', <Money key="p" v={s.sale_price} className="font-bold" />], ['جهة التمويل', financier?.name], ['مبلغ التمويل', Number(s.financed_amount) > 0 ? <Money v={s.financed_amount} /> : null], ['عربية البدل', trade ? <>{trade.make} {trade.model} {trade.model_year ?? ''} · <span dir="ltr">{trade.vin}</span></> : null], ['قيمة البدل', trade ? <Money v={trade.value} /> : null]]} />
      <h2 className="mt-5 font-bold">{t('البنود')}</h2>
      <ol className="mt-2 list-decimal space-y-1 ps-5 text-sm">
        {clauses.map((c) => (
          <li key={c}>{t(c)}</li>
        ))}
      </ol>
      {s.notes && <p className="mt-4 text-sm">{t('بنود إضافية')}: {s.notes}</p>}
    </DocSheet>
  )
}
