import { notFound } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Money } from '@/components/ui'
import { DocSheet, Rows } from '@/components/doc-sheet'
import { conditionLabel } from '@/lib/labels'
import { fmtMoney, today } from '@/lib/format'

/** عرض سعر للعميل: من غير أي تكلفة أو أقل سعر */
export default async function CarQuote({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT()
  const { id } = await params
  const { supabase, tenantId } = await getContext()
  const [{ data: car }, { data: tenant }, { data: photos }] = await Promise.all([
    supabase.from('cars').select('make, model, trim, model_year, condition, color, mileage_km, asking_price, warranty_until').eq('id', id).eq('tenant_id', tenantId).single(),
    supabase.from('tenants').select('name, commercial_register, tax_card').eq('id', tenantId).single(),
    supabase.from('car_files').select('storage_path').eq('car_id', id).eq('tenant_id', tenantId).eq('kind', 'photo').order('is_cover', { ascending: false }).order('created_at').limit(6),
  ])
  if (!car) notFound()
  const urls = photos?.length ? ((await supabase.storage.from('car-files').createSignedUrls(photos.map((p) => p.storage_path), 3600)).data ?? []) : []
  const name = `${car.make} ${car.model} ${car.trim ?? ''} ${car.model_year ?? ''}`.replace(/\s+/g, ' ').trim()
  const km = car.mileage_km != null ? `${car.mileage_km.toLocaleString('en-US')} ${t('كم')}` : null
  const text = [tenant?.name, name, car.color, km, car.asking_price ? `${t('السعر المطلوب')}: ${fmtMoney(car.asking_price)}` : null].filter(Boolean).join('\n')

  return (
    <DocSheet
      tenant={tenant}
      title="عرض سعر"
      no={String(id).slice(0, 8).toUpperCase()}
      date={today()}
      back={`/cars/${id}`}
      sign={['توقيع المعرض']}
      actions={
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-50">
          {t('إرسال واتساب')}
        </a>
      }
    >
      {urls.length > 0 && (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {urls.map((u) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u.signedUrl} src={u.signedUrl ?? ''} alt={name} className="aspect-[4/3] w-full rounded-lg object-cover" />
          ))}
        </div>
      )}
      <Rows rows={[['السيارة', name], ['الحالة', t(conditionLabel[car.condition])], ['اللون', car.color], ['العداد', km], ['السعر المطلوب', car.asking_price ? <Money key="p" v={car.asking_price} className="font-bold" /> : null]]} />
    </DocSheet>
  )
}
