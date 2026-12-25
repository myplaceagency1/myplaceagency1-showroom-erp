import { getT, tm } from '@/lib/i18n'
import { Badge, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { fmtDate } from '@/lib/format'
import { dbError, flash, str } from '@/lib/form'
import { getPlatform, waLink } from '@/lib/platform'

const label: Record<string, string> = { new: 'جديد', contacted: 'اتكلمنا معاه', closed: 'اتقفل' }
const tone: Record<string, 'blue' | 'green' | 'gray'> = { new: 'blue', contacted: 'green', closed: 'gray' }

async function setStatus(fd: FormData) {
  'use server'
  const { supabase } = await getPlatform()
  const { error } = await supabase.from('demo_requests').update({ status: str(fd, 'status') }).eq('id', str(fd, 'id'))
  if (error) flash('/platform/requests', 'error', dbError(error))
  flash('/platform/requests', 'ok', 'اتحدث الطلب')
}

export default async function Requests({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase } = await getPlatform()
  const { data } = await supabase.from('demo_requests').select('*').order('created_at', { ascending: false }).limit(200)
  return (
    <>
      <PageHeader title={t('طلبات العرض التجريبي')} subtitle={t('الناس اللي سابت بياناتها في الموقع')} />
      <Flash sp={sp} />
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
        {!data?.length && <li className="p-6 text-center text-sm text-gray-500">{t('لسه مفيش طلبات.')}</li>}
        {(data ?? []).map((d) => (
          <li key={d.id} className="flex flex-wrap items-start justify-between gap-4 p-4">
            <div className="min-w-0 flex-1 basis-64 text-sm">
              <div className="flex flex-wrap items-center gap-2 text-base font-semibold">{d.name} <Badge tone={tone[d.status]}>{t(label[d.status])}</Badge></div>
              <div className="text-gray-500">{[d.showroom_name, d.city, d.cars_count && t(d.cars_count), fmtDate(d.created_at)].filter(Boolean).join('، ')}</div>
              {d.email && <div dir="ltr" className="text-start text-gray-500 rtl:text-end">{d.email}</div>}
              {d.message && <p className="mt-2 whitespace-pre-wrap">{d.message}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a href={waLink(String(d.phone))} target="_blank" rel="noreferrer" dir="ltr" className="inline-flex min-h-10 items-center rounded-lg border border-gray-300 px-3 text-sm font-semibold hover:bg-gray-50">{d.phone}</a>
              <form action={setStatus} className="flex gap-2">
                <input type="hidden" name="id" value={d.id} />
                <select name="status" aria-label={t('الحالة')} defaultValue={d.status} className={`${inputCls} w-auto`}>
                  {Object.entries(tm(t, label)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <SubmitButton variant="secondary">{t('حفظ')}</SubmitButton>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
