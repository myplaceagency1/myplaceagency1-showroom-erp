import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Field, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { DocSheet, Rows } from '@/components/doc-sheet'
import { todayLocal } from '@/lib/tz'
import { deliveryItems, fuelLevels } from '@/lib/car-cycle'
import { saveDelivery } from '../../../cars/cycle-actions'

/** محضر تسليم العربية: فورم لحد ما يتحفظ، وبعدها ورقة للطباعة والتوقيع */
export default async function Delivery({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const t = await getT()
  const { id } = await params
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('sales')) redirect('/dashboard')
  const [{ data: s }, { data: d }, { data: tenant }] = await Promise.all([
    supabase.from('sales').select('id, status, car:cars!sales_tenant_id_car_id_fkey(make, model, trim, model_year, vin, engine_no, plate_no, color, mileage_km), customer:parties!sales_tenant_id_customer_party_id_fkey(name, national_id, phone)').eq('id', id).eq('tenant_id', tenantId).single(),
    supabase.from('sale_deliveries').select('*').eq('sale_id', id).eq('tenant_id', tenantId).maybeSingle(),
    supabase.from('tenants').select('name, commercial_register, tax_card').eq('id', tenantId).single(),
  ])
  if (!s) notFound()
  const car = s.car as unknown as { make: string; model: string; trim: string | null; model_year: number | null; vin: string; engine_no: string | null; plate_no: string | null; color: string | null; mileage_km: number | null }
  const customer = s.customer as unknown as { name: string; national_id: string | null; phone: string | null }
  const name = `${car.make} ${car.model} ${car.trim ?? ''} ${car.model_year ?? ''}`
  const canEdit = allow('sales', 'create') && s.status === 'posted'

  if (d && !(sp.edit && canEdit)) {
    const got = d.items as string[]
    return (
      <>
        <Flash sp={sp} />
        <DocSheet
          tenant={tenant} title="محضر تسليم سيارة" no={String(id).slice(0, 8).toUpperCase()} date={d.delivered_on} back={`/sales/${id}`}
          actions={canEdit && <Link href={`/sales/${id}/delivery?edit=1`} className="inline-flex items-center rounded-lg border border-gray-300 px-4 text-sm font-semibold">{t('تعديل المحضر')}</Link>}
          sign={['توقيع المستلم', 'توقيع مسؤول التسليم']}
        >
          <Rows rows={[['السيارة', name], ['اللون', car.color], ['رقم الشاسيه', <span key="v" dir="ltr">{car.vin}</span>], ['رقم الموتور', car.engine_no && <span dir="ltr">{car.engine_no}</span>], ['رقم اللوحة', car.plate_no], ['العداد وقت التسليم', d.mileage_km != null ? `${Number(d.mileage_km).toLocaleString('en-US')} ${t('كم')}` : null], ['البنزين', d.fuel && t(fuelLevels[d.fuel as keyof typeof fuelLevels])], ['عدد المفاتيح', d.keys_count]]} />
          <Rows rows={[['المشتري', customer.name], ['المستلم', d.receiver_name], ['الرقم القومي للمستلم', d.receiver_id_no && <span dir="ltr">{d.receiver_id_no}</span>]]} />
          <h2 className="mt-5 font-bold">{t('اتسلم مع العربية')}</h2>
          <ul className="mt-2 grid grid-cols-2 gap-1 text-sm">
            {Object.entries(deliveryItems).map(([k, l]) => <li key={k}>{got.includes(k) ? '☑' : '☐'} {t(l)}</li>)}
          </ul>
          {d.notes && <p className="mt-4 text-sm">{t('ملاحظات')}: {d.notes}</p>}
          <p className="mt-5 text-sm">{t('استلمت السيارة الموضحة وملحقاتها المعلّم عليها بحالتها بعد المعاينة.')}</p>
        </DocSheet>
      </>
    )
  }

  return (
    <>
      <Link href={`/sales/${id}`} className="mb-3 inline-flex min-h-10 items-center text-sm font-semibold text-brand-700">{t('رجوع لصفحة البيع')}</Link>
      <PageHeader title={t('محضر تسليم سيارة')} subtitle={`${name} · ${customer.name}`} />
      <Flash sp={sp} />
      <Card className="max-w-3xl">
        {!canEdit ? (
          <p className="text-sm text-gray-600">{s.status === 'posted' ? t('مش مسموح لك بالعملية دي') : t('التسليم بيتسجل بعد ترحيل البيع')}</p>
        ) : (
          <form action={saveDelivery} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="sale_id" value={id} />
            {d && <input type="hidden" name="id" value={d.id} />}
            <Field label={t('تاريخ التسليم')}><input name="delivered_on" type="date" required defaultValue={d?.delivered_on ?? todayLocal()} className={inputCls} /></Field>
            <Field label={t('العداد وقت التسليم')}><input name="mileage_km" type="number" min={0} defaultValue={d?.mileage_km ?? car.mileage_km ?? ''} className={inputCls} /></Field>
            <Field label={t('عدد المفاتيح')}><input name="keys_count" type="number" min={0} max={10} defaultValue={d?.keys_count ?? 2} className={inputCls} /></Field>
            <Field label={t('البنزين')}>
              <select name="fuel" defaultValue={d?.fuel ?? ''} className={inputCls}>
                <option value="">—</option>
                {Object.entries(fuelLevels).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
              </select>
            </Field>
            <Field label={t('اسم المستلم')}><input name="receiver_name" required maxLength={200} defaultValue={d?.receiver_name ?? customer.name} className={inputCls} /></Field>
            <Field label={t('الرقم القومي للمستلم')}><input name="receiver_id_no" dir="ltr" maxLength={40} defaultValue={d?.receiver_id_no ?? customer.national_id ?? ''} className={inputCls} /></Field>
            <fieldset className="sm:col-span-2">
              <legend className="mb-1 text-sm font-medium text-gray-700">{t('اتسلم مع العربية')}</legend>
              <div className="grid gap-x-4 sm:grid-cols-2">
                {Object.entries(deliveryItems).map(([k, l]) => (
                  <label key={k} className="flex min-h-10 items-center gap-2 text-sm">
                    <input type="checkbox" name={`i_${k}`} defaultChecked={(d?.items as string[] | undefined)?.includes(k)} className="h-4 w-4" /> {t(l)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="sm:col-span-2"><Field label={t('ملاحظات')}><textarea name="notes" rows={2} maxLength={2000} defaultValue={d?.notes ?? ''} className={inputCls} /></Field></div>
            <div><SubmitButton>{t('حفظ محضر التسليم')}</SubmitButton></div>
          </form>
        )}
      </Card>
    </>
  )
}
