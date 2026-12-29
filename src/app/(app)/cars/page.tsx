import { getT, tm, tf } from '@/lib/i18n'
import Link from 'next/link'
import { BrandLogo, hasBrandLogo } from '@/components/brand-logo'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { PhotoUploadButton } from '@/components/photo-upload'
import { STALE_DAYS, daysSince, stockSince } from '@/lib/car-cycle'
import { todayLocal } from '@/lib/tz'
import { carStatusLabel, carStatusTone, conditionLabel, ownershipLabel } from '@/lib/labels'

export default async function CarsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  let q = supabase
    .from('cars')
    .select('id, make, model, trim, model_year, condition, vin, plate_no, color, mileage_km, ownership, status, asking_price, acquired_at, consignment_received_at, created_at, parties:parties!cars_tenant_id_owner_party_id_fkey(name)')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(300)
  const status = sp.status ?? 'stock'
  const today = todayLocal()
  const age = (c: { status: string; acquired_at: string | null; consignment_received_at: string | null; created_at: string }) =>
    ['draft', 'available', 'reserved', 'in_maintenance'].includes(c.status) ? daysSince(stockSince(c), today) : null
  if (status === 'stock') q = q.in('status', ['draft', 'available', 'reserved', 'in_maintenance'])
  else if (status !== 'all') q = q.eq('status', status)
  if (sp.ownership) q = q.eq('ownership', sp.ownership)
  const term = sp.q?.replace(/[,()%*]/g, ' ').trim()
  if (term) q = q.or(`make.ilike.*${term}*,model.ilike.*${term}*,vin.ilike.*${term}*,plate_no.ilike.*${term}*`)
  const gallery = sp.view === 'photos'
  const { data: found } = await q
  const { data: pics } = found?.length
    ? await supabase.from('car_files').select('car_id, storage_path, is_cover').eq('tenant_id', tenantId).eq('kind', 'photo').in('car_id', found.map((c) => c.id)).order('is_cover', { ascending: false }).order('created_at').limit(5000)
    : { data: [] }
  const photos = new Map<string, { path: string; count: number }>()
  for (const f of pics ?? []) {
    const p = photos.get(f.car_id)
    if (p) p.count++
    else photos.set(f.car_id, { path: f.storage_path, count: 1 })
  }
  const missing = (found ?? []).filter((c) => !photos.has(c.id)).length
  const staleCount = (found ?? []).filter((c) => (age(c) ?? 0) > STALE_DAYS).length
  const cars = (found ?? []).filter((c) => (!sp.nophoto || !photos.has(c.id)) && (!sp.stale || (age(c) ?? 0) > STALE_DAYS))
  if (sp.stale) cars.sort((a, b) => (age(b) ?? 0) - (age(a) ?? 0))
  const paths = [...photos.values()].map((p) => p.path)
  const signed = paths.length ? (await supabase.storage.from('car-files').createSignedUrls(paths, 3600)).data ?? [] : []
  const url = new Map(signed.map((s) => [s.path, s.signedUrl]))
  const cover = (id: string) => url.get(photos.get(id)?.path ?? '') ?? undefined
  const link = (patch: Record<string, string | undefined>) => {
    const u = new URLSearchParams()
    for (const [k, v] of Object.entries({ q: sp.q, status: sp.status, ownership: sp.ownership, view: sp.view, nophoto: sp.nophoto, stale: sp.stale, ...patch })) if (v) u.set(k, v)
    return `/cars?${u}`
  }

  const ids = (cars ?? []).map((c) => c.id)
  const { data: prof } = ids.length
    ? await supabase.from('car_profitability').select('car_id, cost_in_stock').in('car_id', ids)
    : { data: [] }
  const cost = new Map((prof ?? []).map((p) => [p.car_id, p.cost_in_stock]))

  return (
    <>
      <PageHeader
        title={t('مخزون السيارات')}
        subtitle={tf(t, '{0} عربية', cars?.length ?? 0)}
        actions={<LinkButton href="/cars/new">{t('عربية جديدة')}</LinkButton>}
      />
      <Flash sp={sp} />
      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm print:hidden">
          {([[undefined, 'جدول'], ['photos', 'صور']] as const).map(([v, l]) => (
            <Link key={l} href={link({ view: v })} aria-current={gallery === Boolean(v) ? 'page' : undefined} className={`rounded-lg px-4 py-2 font-medium ${gallery === Boolean(v) ? 'bg-brand-600 text-white' : 'border border-gray-300 bg-white text-gray-600'}`}>
              {t(l)}
            </Link>
          ))}
          {(missing > 0 || sp.nophoto) && (
            <Link href={sp.nophoto ? link({ nophoto: undefined }) : link({ nophoto: '1', view: 'photos' })} className="rounded-lg px-3 py-2 font-semibold text-amber-800 underline underline-offset-4">
              {sp.nophoto ? t('عرض كل العربيات') : tf(t, '{0} عربية من غير صور', missing)}
            </Link>
          )}
          {(staleCount > 0 || sp.stale) && (
            <Link href={sp.stale ? link({ stale: undefined }) : link({ stale: '1' })} className="rounded-lg px-3 py-2 font-semibold text-red-700 underline underline-offset-4">
              {sp.stale ? t('عرض كل العربيات') : tf(t, '{0} عربية راكدة أكتر من {1} يوم', staleCount, STALE_DAYS)}
            </Link>
          )}
        </div>
        <form className="mb-4 flex flex-wrap gap-2">
          {sp.view && <input type="hidden" name="view" value={sp.view} />}
          <input name="q" defaultValue={sp.q} placeholder={t('ماركة، موديل، شاسيه، لوحة')} className={`${inputCls} max-w-xs`} />
          <select name="status" defaultValue={status} className={`${inputCls} max-w-[11rem]`}>
            <option value="stock">{t('في المخزون')}</option>
            <option value="all">{t('الكل')}</option>
            {Object.entries(tm(t, carStatusLabel)).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <select name="ownership" defaultValue={sp.ownership ?? ''} className={`${inputCls} max-w-[10rem]`}>
            <option value="">{t('كل الملكيات')}</option>
            <option value="owned">{t('ملك المعرض')}</option>
            <option value="consignment">{t('أمانة')}</option>
          </select>
          <button className="rounded-lg border border-gray-300 px-4 text-sm">{t('عرض')}</button>
        </form>
        {gallery ? (
          cars?.length ? (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {cars.map((c) => {
                const src = cover(c.id)
                const name = `${c.make} ${c.model} ${c.trim ?? ''} ${c.model_year ?? ''}`.replace(/\s+/g, ' ').trim()
                return (
                  <li key={c.id} className="flex flex-col overflow-hidden rounded-xl border border-gray-200">
                    <Link href={`/cars/${c.id}`} className="relative block aspect-[4/3] bg-gray-100">
                      {src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={src} alt={name} loading="lazy" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center text-sm text-gray-500">{t('من غير صور')}</span>
                      )}
                      {src && <span className="absolute bottom-2 end-2 rounded-md bg-black/70 px-2 py-0.5 text-xs text-white">{tf(t, '{0} صورة', photos.get(c.id)!.count)}</span>}
                    </Link>
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/cars/${c.id}`} className="font-semibold">{name}</Link>
                        <Badge tone={carStatusTone[c.status]}>{t(carStatusLabel[c.status])}</Badge>
                      </div>
                      <div className="text-sm text-gray-500">{[t(conditionLabel[c.condition]), c.color, c.mileage_km != null && `${c.mileage_km.toLocaleString('en-US')} ${t('كم')}`].filter(Boolean).join(' · ')}</div>
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-lg font-bold">{c.asking_price ? <Money v={c.asking_price} /> : '—'}</span>
                        {allow('cars', 'edit') && <PhotoUploadButton tenantId={tenantId} carId={c.id} label={t('+ رفع صور')} />}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="py-10 text-center text-sm text-gray-500">{t('مفيش عربيات هنا')}</p>
          )
        ) : (
        <Table head={[t('العربية'), t('الشاسيه'), t('الحالة'), t('الملكية'), t('الكيلومترات'), t('بقالها'), t('التكلفة'), t('السعر المطلوب')]} empty={!cars?.length}>
          {(cars ?? []).map((c) => {
            const owner = c.parties as unknown as { name: string } | null
            return (
              <tr key={c.id} className="hover:bg-gray-50">
                <Td>
                  <Link href={`/cars/${c.id}`} className="inline-flex items-center gap-2 font-semibold text-brand-700">
                    {cover(c.id) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover(c.id)} alt="" loading="lazy" className="h-10 w-14 shrink-0 rounded-md object-cover" />
                    ) : (
                      hasBrandLogo(c.make) && <BrandLogo nameEn={c.make} className="h-7 w-8 p-1" />
                    )}
                    {c.make} {c.model} {c.trim ?? ''} {c.model_year ?? ''}
                  </Link>
                  <div className="text-xs text-gray-500">
                    {t(conditionLabel[c.condition])}
                    {c.color ? ` · ${c.color}` : ''}
                  </div>
                </Td>
                <Td className="font-mono text-xs">{c.vin}</Td>
                <Td>
                  <Badge tone={carStatusTone[c.status]}>{t(carStatusLabel[c.status])}</Badge>
                </Td>
                <Td>
                  {t(ownershipLabel[c.ownership])}
                  {owner && <div className="text-xs text-gray-500">{owner.name}</div>}
                </Td>
                <Td>{c.mileage_km != null ? <Money v={c.mileage_km} /> : '—'}</Td>
                <Td className={(age(c) ?? 0) > STALE_DAYS ? 'font-semibold text-red-700' : ''}>{age(c) === null ? '—' : tf(t, '{0} يوم', age(c))}</Td>
                <Td>{c.ownership === 'owned' ? <Money v={cost.get(c.id)} /> : '—'}</Td>
                <Td>{c.asking_price ? <Money v={c.asking_price} /> : '—'}</Td>
              </tr>
            )
          })}
        </Table>
        )}
      </Card>
    </>
  )
}
