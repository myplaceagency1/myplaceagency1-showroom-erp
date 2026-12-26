import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { AutoRefresh } from '@/components/auto-refresh'
import { fmtDate } from '@/lib/format'
import { utcToLocal } from '@/lib/tz'
import { sendMessage } from '../team-actions'

export default async function Chat({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, user } = await getContext()
  const [{ data }, { data: members }] = await Promise.all([
    supabase.from('team_messages').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(100),
    supabase.rpc('team_members', { p_tenant: tenantId }),
  ])
  const people = (members ?? []) as { user_id: string; full_name: string }[]

  return (
    <>
      <PageHeader title={t('دردشة الفريق')} />
      <Flash sp={sp} />
      <AutoRefresh />
      <Card className="max-w-3xl">
        <form action={sendMessage} className="mb-4 flex gap-2">
          <input name="body" required maxLength={1000} autoComplete="off" aria-label={t('رسالة')} placeholder={t('اكتب رسالة…')} className={inputCls} />
          <SubmitButton>{t('إرسال')}</SubmitButton>
        </form>
        <ul className="space-y-3">
          {(data ?? []).map((m) => {
            const at = utcToLocal(m.created_at)
            return (
              <li key={m.id} className={`rounded-xl border border-gray-200 px-3 py-2 text-sm ${m.sender === user.id ? 'ms-8 bg-gray-50' : 'me-8'}`}>
                <div className="text-xs text-gray-500">
                  {people.find((p) => p.user_id === m.sender)?.full_name ?? '—'} · {fmtDate(at.day)} <span dir="ltr">{at.time}</span>
                </div>
                <div className="whitespace-pre-wrap break-words">{m.body}</div>
              </li>
            )
          })}
          {!data?.length && <li className="text-sm text-gray-500">{t('لسه مفيش رسايل')}</li>}
        </ul>
      </Card>
    </>
  )
}
