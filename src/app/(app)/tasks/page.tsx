import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Field, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { fmtDate } from '@/lib/format'
import { todayLocal } from '@/lib/tz'
import { addTask, setTaskStatus } from '../team-actions'

const COLS = [
  ['todo', 'لسه'],
  ['doing', 'شغالين عليه'],
  ['done', 'خلص'],
] as const

export default async function Tasks({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, user } = await getContext()
  const [{ data: tasks }, { data: members }] = await Promise.all([
    supabase.from('tasks').select('*').eq('tenant_id', tenantId).order('due_date', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false }).limit(300),
    supabase.rpc('team_members', { p_tenant: tenantId }),
  ])
  const people = (members ?? []) as { user_id: string; full_name: string }[]
  const nameOf = (id: string) => people.find((p) => p.user_id === id)?.full_name ?? '—'
  const today = todayLocal()

  return (
    <>
      <PageHeader title={t('المهام')} />
      <Flash sp={sp} />
      <Card title={t('مهمة جديدة')} className="mb-6">
        <form action={addTask} className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
          <Field label={t('المهمة')}><input name="title" required maxLength={200} className={inputCls} /></Field>
          <Field label={t('المسؤول')}>
            <select name="assignee" defaultValue={user.id} className={inputCls}>
              {people.map((p) => (
                <option key={p.user_id} value={p.user_id}>{p.full_name}</option>
              ))}
            </select>
          </Field>
          <Field label={t('الميعاد')}><input name="due_date" type="date" className={inputCls} /></Field>
          <SubmitButton>{t('إضافة')}</SubmitButton>
        </form>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        {COLS.map(([status, label]) => {
          const list = (tasks ?? []).filter((x) => x.status === status).slice(0, status === 'done' ? 20 : 300)
          return (
            <Card key={status} title={`${t(label)} (${list.length})`}>
              <ul className="space-y-3">
                {list.map((x) => (
                  <li key={x.id} className="rounded-xl border border-gray-200 p-3 text-sm">
                    <div className="font-semibold">{x.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                      <span>{nameOf(x.assignee)}</span>
                      {x.due_date && <Badge tone={status !== 'done' && x.due_date < today ? 'red' : 'gray'}>{fmtDate(x.due_date)}</Badge>}
                    </div>
                    <div className="mt-2 flex gap-3">
                      {COLS.filter(([s]) => s !== status).map(([s, l]) => (
                        <form key={s} action={setTaskStatus}>
                          <input type="hidden" name="id" value={x.id} />
                          <input type="hidden" name="status" value={s} />
                          <button className="min-h-9 text-xs font-semibold text-brand-700">{t(l)}</button>
                        </form>
                      ))}
                    </div>
                  </li>
                ))}
                {!list.length && <li className="text-sm text-gray-500">{t('مفيش مهام')}</li>}
              </ul>
            </Card>
          )
        })}
      </div>
    </>
  )
}
