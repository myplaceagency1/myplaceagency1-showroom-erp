import Link from 'next/link'
import { getLang, getT, tf } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Money, PageHeader, inputCls, type SP } from '@/components/ui'
import { PrintButton } from '@/components/print-button'
import { fmtDate } from '@/lib/format'
import { BrandLogo } from '@/components/brand-logo'
import { ExportButton } from '@/components/export-button'

const sourceName = (url: string) => (/contactcars\.com/.test(url) ? 'كونتكت كارز' : new URL(url).hostname.replace(/^www\./, ''))

type Brand = { id: string; name_ar: string; name_en: string; agent_name: string | null; hotline: string | null; website: string | null; refreshed_at: string | null }
type Model = { id: string; brand_id: string; model: string; trim: string; model_year: number; price: number | null; prev_price: number | null; price_updated_at: string | null; source_url: string | null }

export default async function BulletinPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const lang = await getLang()
  const sp = await searchParams
  const { supabase } = await getContext()
  const tab = sp.tab === 'news' ? 'news' : sp.tab === 'dealers' ? 'dealers' : 'prices'
  const [{ data: brandsData }, { data: modelsData }, { data: news }, { data: branches }] = await Promise.all([
    supabase.from('bulletin_brands').select('id, name_ar, name_en, agent_name, hotline, website, refreshed_at').order('sort'),
    supabase.from('bulletin_models').select('id, brand_id, model, trim, model_year, price, prev_price, price_updated_at, source_url').order('model').order('price'),
    tab === 'news' ? supabase.from('bulletin_news').select('*').order('published_at', { ascending: false }).limit(60) : Promise.resolve({ data: [] }),
    tab === 'dealers' ? supabase.from('bulletin_branches').select('brand_id, kind, city, address, phone') : Promise.resolve({ data: [] }),
  ])
  const brands = (brandsData ?? []) as Brand[]
  const models = (modelsData ?? []) as Model[]
  const count = new Map<string, number>()
  for (const m of models) count.set(m.brand_id, (count.get(m.brand_id) ?? 0) + 1)
  const name = (b: Brand) => (lang === 'en' ? b.name_en : b.name_ar)
  const q = (sp.q ?? '').trim().toLowerCase()
  const brand = brands.find((b) => b.id === sp.b) ?? (q ? undefined : brands.find((b) => count.get(b.id)))
  const shown = models.filter((m) =>
    q ? `${brands.find((b) => b.id === m.brand_id)?.name_en} ${brands.find((b) => b.id === m.brand_id)?.name_ar} ${m.model} ${m.trim}`.toLowerCase().includes(q) : m.brand_id === brand?.id,
  )
  const last = models.reduce<string | null>((a, m) => (m.price_updated_at && (!a || m.price_updated_at > a) ? m.price_updated_at : a), null)

  return (
    <>
      <PageHeader
        title={t('نشرة السوق')}
        subtitle={last ? tf(t, 'آخر مواصفات وأسعار رسمية وأخبار ووكلاء · آخر تحديث للأسعار {0}', fmtDate(last)) : t('آخر مواصفات وأسعار رسمية وأخبار ووكلاء')}
        actions={
          <>
            {tab === 'prices' && <ExportButton label={t('تصدير إكسيل')} target="#bulletin-prices" />}
            <PrintButton />
          </>
        }
      />
      <div className="mb-6 flex gap-1 rounded-xl border border-gray-200 bg-white p-1 text-sm print:hidden">
        {(
          [
            ['prices', 'الأسعار الرسمية'],
            ['news', 'آخر الأخبار'],
            ['dealers', 'الوكلاء ومراكز الخدمة'],
          ] as const
        ).map(([k, l]) => (
          <Link key={k} href={`/bulletin?tab=${k}`} className={`flex-1 rounded-lg px-4 py-2 text-center font-medium ${tab === k ? 'bg-amber-400 text-gray-900' : 'text-gray-600 hover:bg-gray-100'}`}>
            {t(l)}
          </Link>
        ))}
      </div>

      {tab === 'prices' && (
        <>
          <form className="mb-4 flex gap-2 print:hidden">
            <input type="hidden" name="tab" value="prices" />
            <input name="q" defaultValue={sp.q} placeholder={t('ابحث بالماركة أو الموديل (عربي أو إنجليزي)')} className={`${inputCls} max-w-md`} />
            <button className="rounded-lg border border-gray-300 bg-white px-4 text-sm">{t('بحث')}</button>
          </form>
          <div className="mb-6 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8 print:hidden">
            {brands.map((b) => (
              <Link
                key={b.id}
                href={`/bulletin?tab=prices&b=${b.id}`}
                className={`flex flex-col items-center rounded-xl border px-2 py-3 text-center transition hover:-translate-y-0.5 ${
                  brand?.id === b.id && !q ? 'border-amber-400 bg-amber-50' : 'border-gray-200 bg-white'
                } ${count.get(b.id) ? '' : 'opacity-50'}`}
              >
                <BrandLogo nameEn={b.name_en} className="mb-1.5 h-11 w-14" />
                <span className="text-sm font-bold">{name(b)}</span>
                <span className="text-[11px] text-gray-500">{count.get(b.id) ? tf(t, '{0} فئة', count.get(b.id)!) : t('مفيش سعر رسمي')}</span>
              </Link>
            ))}
          </div>
          <Card
            title={
              q ? (
                tf(t, 'نتايج البحث عن "{0}"', sp.q!)
              ) : brand ? (
                <span className="flex items-center gap-3">
                  <BrandLogo nameEn={brand.name_en} className="h-10 w-12" />
                  <span>
                    {name(brand)}
                    {brand.agent_name ? ` · ${brand.agent_name}` : ''}
                  </span>
                </span>
              ) : (
                t('الأسعار')
              )
            }
          >
            {shown.length ? (
              <div className="overflow-x-auto" id="bulletin-prices">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-gray-500">
                      {[q ? 'الماركة' : null, 'الموديل', 'الفئة', 'السنة', 'السعر الرسمي', 'التغيير', 'آخر تحديث', 'المصدر']
                        .filter(Boolean)
                        .map((h) => (
                          <th key={h} className="px-3 py-2 text-start font-medium">
                            {t(h!)}
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {shown.map((m) => {
                      const diff = m.price && m.prev_price ? m.price - m.prev_price : 0
                      const b = brands.find((x) => x.id === m.brand_id)
                      return (
                        <tr key={m.id}>
                          {q && (
                            <td className="px-3 py-2">
                              {b && (
                                <span className="flex items-center gap-2">
                                  <BrandLogo nameEn={b.name_en} className="h-7 w-8" />
                                  {name(b)}
                                </span>
                              )}
                            </td>
                          )}
                          <td className="px-3 py-2 font-semibold">{m.model}</td>
                          <td className="px-3 py-2">{m.trim || '—'}</td>
                          <td className="px-3 py-2 tabular-nums">{m.model_year}</td>
                          <td className="px-3 py-2 font-bold">{m.price ? <Money v={m.price} /> : '—'}</td>
                          <td className={`px-3 py-2 tabular-nums ${diff > 0 ? 'text-red-700' : diff < 0 ? 'text-green-700' : 'text-gray-400'}`} dir="ltr">
                            {diff ? `${diff > 0 ? '▲' : '▼'} ${Math.abs(diff).toLocaleString('en-US')} (${((diff / (m.prev_price || 1)) * 100).toFixed(1)}%)` : '—'}
                          </td>
                          <td className="px-3 py-2 text-gray-500">{m.price_updated_at ? fmtDate(m.price_updated_at) : '—'}</td>
                          <td className="px-3 py-2">
                            {m.source_url && (
                              <a href={m.source_url} target="_blank" rel="noreferrer" className="text-xs text-brand-700 hover:underline">
                                {t(sourceName(m.source_url))}
                              </a>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-gray-500">{t('كونتكت كارز مش منزّل سعر وكيل رسمي للماركة دي حاليًا. أول ما يتنشر هيظهر هنا بعد المراجعة.')}</p>
            )}
            {shown.length > 0 && (
              <p className="mt-4 text-xs text-gray-500">{t('الأسعار الرسمية من الوكيل كما هي منشورة على كونتكت كارز، وممكن تتغير. اضغط على المصدر علشان تشوف الصفحة الأصلية.')}</p>
            )}
          </Card>
        </>
      )}

      {tab === 'news' && (
        <div className="grid gap-4 md:grid-cols-2">
          {(news ?? []).map((n) => (
            <article key={n.id} className="rounded-2xl border border-gray-200 bg-white p-5">
              <div className="mb-2 flex items-center gap-2 text-xs text-gray-500">
                {(() => {
                  const nb = brands.find((x) => x.id === n.brand_id)
                  return nb ? <BrandLogo nameEn={nb.name_en} className="h-8 w-10" /> : null
                })()}
                {n.published_at && <span>{fmtDate(n.published_at)}</span>}
                {n.source_name && <span>· {n.source_name}</span>}
              </div>
              <h3 className="font-bold leading-relaxed">{n.title}</h3>
              {n.summary && <p className="mt-2 text-sm leading-relaxed text-gray-600">{n.summary}</p>}
              {n.source_url && (
                <a href={n.source_url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-brand-700 hover:underline">
                  {t('اقرأ الخبر كامل')} ←
                </a>
              )}
            </article>
          ))}
          {!news?.length && <p className="col-span-2 py-8 text-center text-sm text-gray-500">{t('مفيش أخبار منشورة لسه.')}</p>}
        </div>
      )}

      {tab === 'dealers' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {brands
            .filter((b) => b.agent_name || b.hotline)
            .map((b) => {
              const br = (branches ?? []).filter((x) => x.brand_id === b.id)
              return (
                <div key={b.id} className="rounded-2xl border border-gray-200 bg-white p-5">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <BrandLogo nameEn={b.name_en} className="h-12 w-14" />
                      <div>
                      <div className="text-lg font-bold">{name(b)}</div>
                      <div className="text-sm text-gray-600">{b.agent_name}</div>
                      </div>
                    </div>
                    {br.length > 0 && <span className="text-xs text-gray-500">{tf(t, '{0} فرع', br.length)}</span>}
                  </div>
                  {b.hotline && (
                    <a href={`tel:${b.hotline}`} className="mt-3 inline-block font-bold tabular-nums text-brand-700" dir="ltr">
                      {b.hotline}
                    </a>
                  )}
                  {br.length > 0 && (
                    <ul className="mt-3 space-y-1 border-t border-gray-100 pt-3 text-sm text-gray-600">
                      {br.slice(0, 6).map((x, i) => (
                        <li key={i}>
                          {x.city} {x.address && `· ${x.address}`} {x.phone && <span dir="ltr">· {x.phone}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {b.website && (
                    <a href={b.website} target="_blank" rel="noreferrer" className="mt-3 inline-block text-xs text-brand-700 hover:underline">
                      {t('موقع الوكيل')}
                    </a>
                  )}
                </div>
              )
            })}
          {!brands.some((b) => b.agent_name || b.hotline) && <p className="col-span-3 py-8 text-center text-sm text-gray-500">{t('بيانات الوكلاء لسه بتتضاف.')}</p>}
        </div>
      )}
    </>
  )
}
