import Link from 'next/link'
import { getT, tf } from '@/lib/i18n'
import { Badge, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { fmtDate, fmtMoney } from '@/lib/format'
import { getSubscribers, stateLabel, stateTone, type SubState } from '@/lib/platform'

export default async function Tenants({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const all = await getSubscribers()
  const q = (sp.q ?? '').trim().toLowerCase()
  const found = all.filter((s) => !q || [s.name, s.owner_name, s.owner_email, s.owner_phone, s.contact_name, s.contact_phone, s.city].some((v) => v?.toLowerCase().includes(q)))
  const list = found.filter((s) => !sp.state || s.state === sp.state)
  const states = (Object.keys(stateLabel) as SubState[]).filter((k) => all.some((s) => s.state === k))
  const href = (state?: string) => '/platform/tenants?' + new URLSearchParams({ ...(q && { q }), ...(state && { state }) })
  const chip = (on: boolean) => `inline-flex min-h-10 items-center rounded-full border px-4 text-sm ${on ? 'border-gray-900 bg-gray-900 font-semibold text-white dark:border-gray-300' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`

  return (
    <>
      <PageHeader title={t('المشتركين')} subtitle={tf(t, '{0} معرض', String(all.length))} />
      <Flash sp={sp} />
      <form className="mb-3 flex gap-2">
        {sp.state && <input type="hidden" name="state" value={sp.state} />}
        <input name="q" type="search" defaultValue={sp.q ?? ''} aria-label={t('بحث')} placeholder={t('اسم المعرض أو المالك أو التليفون')} className={`${inputCls} min-h-11`} />
        <SubmitButton variant="secondary">{t('بحث')}</SubmitButton>
      </form>
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href={href()} className={chip(!sp.state)}>{t('الكل')} ({found.length})</Link>
        {states.map((k) => (
          <Link key={k} href={href(k)} className={chip(sp.state === k)}>{t(stateLabel[k])} ({found.filter((s) => s.state === k).length})</Link>
        ))}
      </div>
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
        {!list.length && <li className="p-6 text-center text-sm text-gray-500">{t('مفيش معارض بالبحث ده.')}</li>}
        {list.map((s) => (
          <li key={s.id}>
            <Link href={`/platform/tenants/${s.id}`} className="grid gap-x-6 gap-y-1 p-4 hover:bg-gray-50 sm:grid-cols-[1.4fr_1.3fr_1fr_7.5rem] sm:items-center">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{s.name}</span>
                <span className="block truncate text-sm text-gray-500">{s.owner_is_admin || !s.owner_email ? t('مالوش مالك') : s.owner_name || s.owner_email}</span>
              </span>
              <span className="text-sm">
                {s.plan ? tf(t, 'باقة {0}، {1} ج.م شهريًا', t(s.plan), fmtMoney(s.price)) : t('من غير باقة')}
              </span>
              <span className="text-sm text-gray-500">
                {s.status === 'trial' ? tf(t, 'التجربة لحد {0}', fmtDate(s.trial_ends_at)) : s.paid_until ? tf(t, 'مدفوع لحد {0}', fmtDate(s.paid_until)) : t('من غير تاريخ انتهاء')}
              </span>
              <span><Badge tone={stateTone[s.state]}>{t(stateLabel[s.state])}</Badge></span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
