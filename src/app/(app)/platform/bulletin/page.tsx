import Link from 'next/link'
import { BrandLogo } from '@/components/brand-logo'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Field, Flash, Money, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { dbError, flash, num, str } from '@/lib/form'
import { aiEnabled } from '@/lib/ai/client'
import { refreshBrandPrices, refreshNews } from '@/lib/ai/bulletin'

const back = '/platform/bulletin'

async function admin() {
  const ctx = await getContext()
  const { data } = await ctx.supabase.from('profiles').select('is_platform_admin').eq('id', ctx.user.id).single()
  if (!data?.is_platform_admin) redirect('/dashboard')
  return ctx
}

async function decidePrice(fd: FormData) {
  'use server'
  const { supabase } = await admin()
  const ids = String(fd.get('ids') ?? '').split(',').filter(Boolean)
  for (const id of ids) {
    const { error } = await supabase.rpc('approve_bulletin_price', { p_id: id, p_approve: str(fd, 'do') === 'approve' })
    if (error) flash(back, 'error', dbError(error))
  }
  revalidatePath('/bulletin')
  flash(back, 'ok', 'اتحدثت النشرة')
}

async function decideNews(fd: FormData) {
  'use server'
  const { supabase } = await admin()
  const { error } = await supabase.from('bulletin_news').update({ status: str(fd, 'do') === 'approve' ? 'published' : 'rejected' }).eq('id', str(fd, 'id'))
  if (error) flash(back, 'error', dbError(error))
  flash(back, 'ok', 'تم')
}

async function saveModel(fd: FormData) {
  'use server'
  const { supabase } = await admin()
  const row = { brand_id: str(fd, 'brand_id'), model: str(fd, 'model'), trim: str(fd, 'trim') ?? '', model_year: num(fd, 'model_year'), price: num(fd, 'price'), source_url: str(fd, 'source_url'), active: true }
  if (!row.model || !row.model_year) flash(back, 'error', 'اكتب الموديل والسنة')
  const { error } = await supabase.from('bulletin_models').upsert(row, { onConflict: 'brand_id,model,trim,model_year' })
  if (error) flash(back, 'error', dbError(error))
  revalidatePath('/bulletin')
  flash(back, 'ok', 'السعر اتحفظ')
}

/** لصق من إكسيل: الماركة (إنجليزي) | الموديل | الفئة | السنة | السعر */
async function pasteModels(fd: FormData) {
  'use server'
  const { supabase } = await admin()
  const { data: brands } = await supabase.from('bulletin_brands').select('id, name_en, name_ar')
  const find = (s: string) => (brands ?? []).find((b) => b.name_en.toLowerCase() === s.toLowerCase() || b.name_ar === s)?.id
  const rows = String(fd.get('rows') ?? '')
    .split('\n')
    .map((l) => l.split(/\t|,/).map((c) => c.trim()))
    .filter((c) => c.length >= 5 && find(c[0]) && Number(c[3]) > 1990 && Number(c[4].replace(/[^\d.]/g, '')) > 0)
    .map((c) => ({ brand_id: find(c[0])!, model: c[1], trim: c[2] ?? '', model_year: Number(c[3]), price: Number(c[4].replace(/[^\d.]/g, '')), active: true }))
  if (!rows.length) flash(back, 'error', 'مفيش سطور صحيحة. الترتيب: الماركة، الموديل، الفئة، السنة، السعر')
  const { error } = await supabase.from('bulletin_models').upsert(rows, { onConflict: 'brand_id,model,trim,model_year' })
  if (error) flash(back, 'error', dbError(error))
  revalidatePath('/bulletin')
  flash(back, 'ok', `اتحفظ ${rows.length} سعر`)
}

async function saveBrand(fd: FormData) {
  'use server'
  const { supabase } = await admin()
  const { error } = await supabase
    .from('bulletin_brands')
    .update({ agent_name: str(fd, 'agent_name'), hotline: str(fd, 'hotline'), website: str(fd, 'website') })
    .eq('id', str(fd, 'id'))
  if (error) flash(back, 'error', dbError(error))
  flash(back, 'ok', 'اتحفظ')
}

async function refreshNow(fd: FormData) {
  'use server'
  const { supabase } = await admin()
  const id = str(fd, 'brand_id')
  if (id === 'news') {
    const r = await refreshNews(supabase)
    flash(back, r.error ? 'error' : 'ok', r.error ? 'الذكاء الاصطناعي لسه مش متفعل' : `لقى ${r.queued} خبر مستنيين مراجعتك`)
  }
  const { data: b } = await supabase.from('bulletin_brands').select('id, name_en, name_ar').eq('id', id).single()
  if (!b) flash(back, 'error', 'الماركة مش موجودة')
  const r = await refreshBrandPrices(supabase, b!)
  flash(back, r.error ? 'error' : 'ok', r.error ? 'الذكاء الاصطناعي لسه مش متفعل' : `لقى ${r.found} سعر، منهم ${r.queued} جديد أو متغير مستني مراجعتك`)
}

export default async function BulletinAdmin({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase } = await admin()
  const [{ data: brands }, { data: pending }, { data: news }] = await Promise.all([
    supabase.from('bulletin_brands').select('*').order('sort'),
    supabase.from('bulletin_pending').select('*').eq('status', 'pending').order('model'),
    supabase.from('bulletin_news').select('*').eq('status', 'pending').order('published_at', { ascending: false }),
  ])
  const byBrand = new Map<string, typeof pending>()
  for (const p of pending ?? []) byBrand.set(p.brand_id, [...(byBrand.get(p.brand_id) ?? []), p])
  const bname = (id: string) => brands?.find((b) => b.id === id)?.name_ar ?? ''

  return (
    <>
      <PageHeader title={t('إدارة نشرة السوق')} subtitle={t('الأسعار اللي الذكاء الاصطناعي بيلاقيها بتستنى موافقتك قبل ما تظهر لكل المعارض')} actions={<Link href="/bulletin" className="text-sm text-brand-700">{t('عرض النشرة')}</Link>} />
      <Flash sp={sp} />
      {!aiEnabled() && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          {t('التحديث الأوتوماتيك محتاج ANTHROPIC_API_KEY وSUPABASE_SERVICE_ROLE_KEY وCRON_SECRET في Vercel. لحد ما يتحطوا، تقدر تضيف الأسعار بإيدك أو تلصقها من إكسيل.')}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card title={`${t('تحديثات أسعار مستنية مراجعة')} (${pending?.length ?? 0})`}>
            {[...byBrand].map(([bid, rows]) => (
              <div key={bid} className="mb-5 rounded-xl border border-gray-100 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold">{bname(bid)}</span>
                  <div className="flex gap-2">
                    {(['approve', 'reject'] as const).map((d) => (
                      <form key={d} action={decidePrice}>
                        <input type="hidden" name="ids" value={rows!.map((r) => r.id).join(',')} />
                        <input type="hidden" name="do" value={d} />
                        <SubmitButton variant={d === 'approve' ? 'primary' : 'secondary'} className="px-3 py-1 text-xs">
                          {t(d === 'approve' ? 'اعتماد الكل' : 'رفض الكل')}
                        </SubmitButton>
                      </form>
                    ))}
                  </div>
                </div>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-gray-100">
                    {rows!.map((r) => (
                      <tr key={r.id}>
                        <td className="py-1.5">
                          {r.model} {r.trim} {r.model_year}
                        </td>
                        <td className="py-1.5 text-gray-400 line-through">{r.old_price ? <Money v={r.old_price} /> : t('جديد')}</td>
                        <td className="py-1.5 font-semibold">
                          <Money v={r.price} />
                        </td>
                        <td className="py-1.5">
                          {r.source_url && (
                            <a href={r.source_url} target="_blank" rel="noreferrer" className="text-xs text-brand-700 hover:underline">
                              {t('المصدر')}
                            </a>
                          )}
                        </td>
                        <td className="py-1.5">
                          <form action={decidePrice} className="flex gap-1">
                            <input type="hidden" name="ids" value={r.id} />
                            <button name="do" value="approve" className="rounded border border-green-300 px-2 text-xs text-green-700">✓</button>
                            <button name="do" value="reject" className="rounded border border-red-300 px-2 text-xs text-red-700">✕</button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            {!pending?.length && <p className="text-sm text-gray-500">{t('مفيش تحديثات مستنية.')}</p>}
          </Card>

          <Card title={`${t('أخبار مستنية مراجعة')} (${news?.length ?? 0})`}>
            <div className="space-y-3">
              {(news ?? []).map((n) => (
                <div key={n.id} className="rounded-xl border border-gray-100 p-3 text-sm">
                  <div className="font-semibold">{n.title}</div>
                  <p className="mt-1 text-gray-600">{n.summary}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <a href={n.source_url} target="_blank" rel="noreferrer" className="text-xs text-brand-700 hover:underline">
                      {n.source_name ?? t('المصدر')}
                    </a>
                    <form action={decideNews} className="ms-auto flex gap-1">
                      <input type="hidden" name="id" value={n.id} />
                      <button name="do" value="approve" className="rounded-lg bg-green-600 px-3 py-1 text-xs text-white">{t('نشر')}</button>
                      <button name="do" value="reject" className="rounded-lg border border-gray-300 px-3 py-1 text-xs">{t('رفض')}</button>
                    </form>
                  </div>
                </div>
              ))}
              {!news?.length && <p className="text-sm text-gray-500">{t('مفيش أخبار مستنية.')}</p>}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title={t('تحديث دلوقتي بالذكاء الاصطناعي')}>
            <form action={refreshNow} className="flex gap-2">
              <select name="brand_id" className={inputCls}>
                <option value="news">{t('أخبار الأسبوع')}</option>
                {(brands ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name_ar} / {b.name_en}
                  </option>
                ))}
              </select>
              <SubmitButton>{t('دوّر')}</SubmitButton>
            </form>
            <p className="mt-2 text-xs text-gray-500">{t('بياخد دقيقة تقريبًا. وكل يوم الصبح بيتحدث 3 ماركات أوتوماتيك، والأخبار كل اتنين.')}</p>
          </Card>

          <Card title={t('إضافة أو تعديل سعر')}>
            <form action={saveModel} className="grid grid-cols-2 gap-3">
              <Field label={t('الماركة')}>
                <select name="brand_id" className={inputCls}>
                  {(brands ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name_ar}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('الموديل')}>
                <input name="model" required className={inputCls} />
              </Field>
              <Field label={t('الفئة')}>
                <input name="trim" className={inputCls} />
              </Field>
              <Field label={t('السنة')}>
                <input name="model_year" type="number" required defaultValue={new Date().getFullYear()} className={inputCls} />
              </Field>
              <Field label={t('السعر')}>
                <input name="price" type="number" required className={inputCls} />
              </Field>
              <Field label={t('رابط المصدر')}>
                <input name="source_url" dir="ltr" className={inputCls} />
              </Field>
              <div className="col-span-2">
                <SubmitButton>{t('حفظ')}</SubmitButton>
              </div>
            </form>
          </Card>

          <Card title={t('لصق أسعار من إكسيل')}>
            <form action={pasteModels} className="space-y-2">
              <textarea name="rows" rows={6} dir="ltr" placeholder={'Hyundai\tElantra\tSmart\t2026\t1250000'} className={`${inputCls} font-mono text-xs`} />
              <p className="text-xs text-gray-500">{t('انسخ الأعمدة بالترتيب ده: الماركة، الموديل، الفئة، السنة، السعر.')}</p>
              <SubmitButton variant="secondary">{t('حفظ الأسعار')}</SubmitButton>
            </form>
          </Card>

          <Card title={t('بيانات الوكلاء')}>
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {(brands ?? []).map((b) => (
                <details key={b.id} className="rounded-lg border border-gray-100 px-3 py-2 text-sm">
                  <summary className="flex cursor-pointer items-center gap-2">
                    <BrandLogo nameEn={b.name_en} className="h-7 w-8 p-1" />
                    {b.name_ar} {b.agent_name && <span className="text-xs text-gray-500">· {b.agent_name}</span>}
                  </summary>
                  <form action={saveBrand} className="mt-2 grid gap-2">
                    <input type="hidden" name="id" value={b.id} />
                    <input name="agent_name" defaultValue={b.agent_name ?? ''} placeholder={t('اسم الوكيل')} className={inputCls} />
                    <input name="hotline" defaultValue={b.hotline ?? ''} placeholder={t('الخط الساخن')} dir="ltr" className={inputCls} />
                    <input name="website" defaultValue={b.website ?? ''} placeholder="https://" dir="ltr" className={inputCls} />
                    <SubmitButton variant="secondary">{t('حفظ')}</SubmitButton>
                  </form>
                </details>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  )
}
