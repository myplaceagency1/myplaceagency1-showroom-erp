import { getT, tm } from '@/lib/i18n'
import { redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { fmtDate } from '@/lib/format'
import { dbError, flash, str } from '@/lib/form'

const subLabel: Record<string, string> = {
  trial: 'فترة تجريبية',
  active: 'مشترك',
  past_due: 'متأخر في الدفع',
  suspended: 'موقوف',
  cancelled: 'ملغي',
}
const subTone: Record<string, 'blue' | 'green' | 'amber' | 'red' | 'gray'> = {
  trial: 'blue',
  active: 'green',
  past_due: 'amber',
  suspended: 'red',
  cancelled: 'gray',
}

async function setStatus(fd: FormData) {
  'use server'
  const { supabase } = await getContext()
  const { error } = await supabase.from('tenants').update({ subscription_status: str(fd, 'status'), trial_ends_at: str(fd, 'trial_ends_at') }).eq('id', str(fd, 'tenant_id'))
  if (error) flash('/platform', 'error', dbError(error))
  flash('/platform', 'ok', 'اتحدث الاشتراك')
}

type TenantRow = { id: string; name: string; subscription_status: string; trial_ends_at: string | null; created_at: string; members: number; cars: number; sales_30d: number; owner_email: string | null }

export default async function PlatformPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, user } = await getContext()
  const { data: me } = await supabase.from('profiles').select('is_platform_admin').eq('id', user.id).single()
  if (!me?.is_platform_admin) redirect('/dashboard')
  const { data } = await supabase.rpc('platform_tenants')
  const tenants = (data ?? []) as TenantRow[]
  const count = (s: string) => tenants.filter((x) => x.subscription_status === s).length

  return (
    <>
      <PageHeader title={t('إدارة المنصة')} subtitle={t('كل المعارض المشتركة في السيستم')} />
      <Flash sp={sp} />
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Stat label={t('كل المعارض')} value={tenants.length} />
        <Stat label={t('مشتركين')} value={count('active')} />
        <Stat label={t('فترة تجريبية')} value={count('trial')} />
        <Stat label={t('متأخرين أو موقوفين')} value={count('past_due') + count('suspended')} />
      </div>
      <Card>
        <Table head={[t('المعرض'), t('المالك'), t('الموظفين'), t('العربيات'), t('مبيعات 30 يوم'), t('اتسجل'), t('الاشتراك')]} empty={!tenants.length}>
          {tenants.map((tn) => (
            <tr key={tn.id} className="align-top">
              <Td className="font-semibold">{tn.name}</Td>
              <Td>
                <span dir="ltr">{tn.owner_email}</span>
              </Td>
              <Td>{tn.members}</Td>
              <Td>{tn.cars}</Td>
              <Td>{tn.sales_30d}</Td>
              <Td>{fmtDate(tn.created_at)}</Td>
              <Td>
                <Badge tone={subTone[tn.subscription_status]}>{t(subLabel[tn.subscription_status])}</Badge>
                {tn.subscription_status === 'trial' && tn.trial_ends_at && <div className="text-xs text-gray-500">{t('لحد')} {fmtDate(tn.trial_ends_at)}</div>}
                <form action={setStatus} className="mt-2 flex gap-1">
                  <input type="hidden" name="tenant_id" value={tn.id} />
                  <input type="hidden" name="trial_ends_at" value={tn.trial_ends_at ?? ''} />
                  <select name="status" defaultValue={tn.subscription_status} className={`${inputCls} py-1 text-xs`}>
                    {Object.entries(tm(t, subLabel)).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <SubmitButton variant="secondary" className="px-2 py-1 text-xs">
                    {t('حفظ')}
                  </SubmitButton>
                </form>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
