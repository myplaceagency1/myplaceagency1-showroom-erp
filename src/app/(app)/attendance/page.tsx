import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Flash, PageHeader, Table, Td, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { fmtDate } from '@/lib/format'
import { addDays, todayLocal, utcToLocal } from '@/lib/tz'
import { punch } from '../team-actions'

export default async function Attendance({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, user } = await getContext()
  const today = todayLocal()
  const [{ data: rows }, { data: members }] = await Promise.all([
    supabase.from('attendance').select('*').eq('tenant_id', tenantId).gte('day', addDays(today, -30)).order('day', { ascending: false }).order('check_in').limit(1000),
    supabase.rpc('team_members', { p_tenant: tenantId }),
  ])
  const people = (members ?? []) as { user_id: string; full_name: string }[]
  const mine = (rows ?? []).find((r) => r.user_id === user.id && r.day === today)

  return (
    <>
      <PageHeader title={t('الحضور والانصراف')} subtitle={t('آخر ٣٠ يوم')} />
      <Flash sp={sp} />
      {!mine?.check_out && (
        <form action={punch} className="mb-6">
          <SubmitButton className="min-h-12 px-8">{t(mine ? 'تسجيل انصراف' : 'تسجيل حضور')}</SubmitButton>
        </form>
      )}
      <Card>
        <Table head={[t('اليوم'), t('الموظف'), t('حضور'), t('انصراف'), t('الساعات')]} empty={!rows?.length}>
          {(rows ?? []).map((r) => (
            <tr key={r.id}>
              <Td>{fmtDate(r.day)}</Td>
              <Td>{people.find((p) => p.user_id === r.user_id)?.full_name ?? '—'}</Td>
              <Td><span dir="ltr">{utcToLocal(r.check_in).time}</span></Td>
              <Td>{r.check_out ? <span dir="ltr">{utcToLocal(r.check_out).time}</span> : '—'}</Td>
              <Td>{r.check_out ? ((new Date(r.check_out).getTime() - new Date(r.check_in).getTime()) / 36e5).toFixed(1) : '—'}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
