import { getT, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Field, Flash, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { fmtDate } from '@/lib/format'
import { todayLocal } from '@/lib/tz'
import { decideLeave, requestLeave } from '../team-actions'

const KINDS = { annual: 'اعتيادي', casual: 'عارضة', sick: 'مرضي', unpaid: 'بدون أجر' } as const
const STATUS = { pending: 'مستني', approved: 'متوافق عليها', rejected: 'مرفوضة', cancelled: 'ملغية' } as const

export default async function Leave({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, user, allow } = await getContext()
  const [{ data: rows }, { data: members }] = await Promise.all([
    supabase.from('leave_requests').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(200),
    supabase.rpc('team_members', { p_tenant: tenantId }),
  ])
  const people = (members ?? []) as { user_id: string; full_name: string }[]

  return (
    <>
      <PageHeader title={t('الإجازات')} />
      <Flash sp={sp} />
      <Card title={t('طلب إجازة')} className="mb-6">
        <form action={requestLeave} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_2fr_auto]">
          <Field label={t('النوع')}>
            <select name="kind" className={inputCls}>
              {Object.entries(tm(t, KINDS)).map(([k, l]) => (
                <option key={k} value={k}>{l}</option>
              ))}
            </select>
          </Field>
          <Field label={t('من')}><input name="from_date" type="date" required defaultValue={todayLocal()} className={inputCls} /></Field>
          <Field label={t('لحد')}><input name="to_date" type="date" required defaultValue={todayLocal()} className={inputCls} /></Field>
          <Field label={t('السبب')}><input name="reason" maxLength={500} className={inputCls} /></Field>
          <SubmitButton>{t('إرسال')}</SubmitButton>
        </form>
      </Card>
      <Card title={t('الطلبات')}>
        <Table head={[t('الموظف'), t('النوع'), t('من'), t('لحد'), t('السبب'), t('الحالة'), '']} empty={!rows?.length}>
          {(rows ?? []).map((r) => (
            <tr key={r.id}>
              <Td>{people.find((p) => p.user_id === r.user_id)?.full_name ?? '—'}</Td>
              <Td>{tm(t, KINDS)[r.kind as keyof typeof KINDS]}</Td>
              <Td>{fmtDate(r.from_date)}</Td>
              <Td>{fmtDate(r.to_date)}</Td>
              <Td>{r.reason}{r.decision_note && <div className="text-xs text-gray-500">{r.decision_note}</div>}</Td>
              <Td><Badge tone={r.status === 'approved' ? 'green' : r.status === 'rejected' ? 'red' : 'amber'}>{tm(t, STATUS)[r.status as keyof typeof STATUS]}</Badge></Td>
              <Td>
                {r.status === 'pending' && allow('users', 'edit') && (
                  <form action={decideLeave} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <input name="note" placeholder={t('سبب الرفض')} className={`${inputCls} w-36`} />
                    <button name="status" value="approved" className="min-h-9 text-xs font-semibold text-brand-700">{t('موافقة')}</button>
                    <button name="status" value="rejected" className="min-h-9 text-xs font-semibold text-red-700">{t('رفض')}</button>
                  </form>
                )}
                {r.status === 'pending' && r.user_id === user.id && !allow('users', 'edit') && (
                  <form action={decideLeave}>
                    <input type="hidden" name="id" value={r.id} />
                    <button name="status" value="cancelled" className="min-h-9 text-xs font-semibold text-red-700">{t('سحب الطلب')}</button>
                  </form>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
