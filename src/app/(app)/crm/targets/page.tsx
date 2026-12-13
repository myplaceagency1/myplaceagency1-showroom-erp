import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT, tf } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Field, Flash, LinkButton, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { Progress } from '@/components/progress'
import { dbError, flash, num, str } from '@/lib/form'
import { ago, alertLabel, type Alert, type TargetRow } from '@/lib/crm-alerts'

const back = '/crm/targets'
const int = (fd: FormData, k: string) => {
  const v = num(fd, k)
  return v === null || v === undefined ? null : Math.max(0, Math.round(v))
}

async function saveDefaults(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase.from('crm_settings').upsert({
    tenant_id: tenantId,
    daily_calls: int(fd, 'daily_calls') ?? 30,
    daily_visits: int(fd, 'daily_visits') ?? 3,
    monthly_won: int(fd, 'monthly_won') ?? 4,
    new_lead_alert_hours: Math.min(168, Math.max(1, int(fd, 'new_lead_alert_hours') ?? 2)),
    stale_interest_days: Math.min(90, Math.max(1, int(fd, 'stale_interest_days') ?? 7)),
    overdue_alert_count: Math.min(500, Math.max(1, int(fd, 'overdue_alert_count') ?? 5)),
    updated_at: new Date().toISOString(),
  })
  if (error) flash(back, 'error', dbError(error))
  flash(back, 'ok', 'اتحفظت الإعدادات')
}

async function saveTarget(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const userId = str(fd, 'user_id')!
  const row = { daily_calls: int(fd, 'daily_calls'), daily_visits: int(fd, 'daily_visits'), monthly_won: int(fd, 'monthly_won') }
  const { error } = Object.values(row).every((v) => v === null)
    ? await supabase.from('sales_targets').delete().eq('tenant_id', tenantId).eq('user_id', userId)
    : await supabase.from('sales_targets').upsert({ tenant_id: tenantId, user_id: userId, ...row, updated_at: new Date().toISOString() })
  if (error) flash(back, 'error', dbError(error))
  flash(back, 'ok', 'اتحفظ الهدف')
}

export default async function TargetsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('crm')) redirect('/dashboard')
  const manager = allow('reports') || allow('users')

  const [{ data: progress }, { data: alerts }, { data: settings }, { data: custom }] = await Promise.all([
    supabase.rpc('sales_targets_progress', { p_tenant: tenantId }),
    supabase.rpc('crm_alerts', { p_tenant: tenantId }),
    supabase.from('crm_settings').select('*').eq('tenant_id', tenantId).maybeSingle(),
    supabase.from('sales_targets').select('user_id, daily_calls, daily_visits, monthly_won').eq('tenant_id', tenantId),
  ])
  const rows = (progress ?? []) as TargetRow[]
  const list = (alerts ?? []) as Alert[]
  const own = new Map((custom ?? []).map((c) => [c.user_id, c]))
  const d = settings ?? { daily_calls: 30, daily_visits: 3, monthly_won: 4, new_lead_alert_hours: 2, stale_interest_days: 7, overdue_alert_count: 5 }

  return (
    <>
      <PageHeader
        title={t('الأهداف والتنبيهات')}
        subtitle={t('هدف كل بائع النهارده والشهر ده، والعملاء اللي محتاجين حد يكلمهم')}
        actions={<LinkButton href="/crm/activity" variant="secondary">{t('نشاط فريق المبيعات')}</LinkButton>}
      />
      <Flash sp={sp} />

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Card title={t('الأهداف')}>
          {rows.length ? (
            <div className="space-y-5">
              {rows.map((r, i) => {
                const score = (r.calls_target ? r.calls_done / r.calls_target : 0) + (r.visits_target ? r.visits_done / r.visits_target : 0)
                const c = own.get(r.user_id)
                return (
                  <div key={r.user_id} className="rounded-xl border border-gray-100 p-4">
                    <div className="mb-3 flex items-center gap-2">
                      {manager && rows.length > 1 && <span className="grid h-6 w-6 place-items-center rounded-full bg-gray-100 text-xs font-bold tabular-nums">{i + 1}</span>}
                      <span className="font-semibold">{r.full_name}</span>
                      {score >= 2 && <Badge tone="green">{t('حقق هدف النهارده')}</Badge>}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Progress label={t('مكالمات النهارده')} done={r.calls_done} target={r.calls_target} />
                      <Progress label={t('زيارات وتجارب النهارده')} done={r.visits_done} target={r.visits_target} />
                      <Progress label={t('مبيعات الشهر')} done={r.won_done} target={r.won_target} />
                    </div>
                    {manager && (
                      <details className="mt-3 text-sm">
                        <summary className="cursor-pointer text-xs text-gray-500">{t(c ? 'هدف مخصص' : 'بيتطبق عليه الهدف الافتراضي')} · {t('تعديل')}</summary>
                        <form action={saveTarget} className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <input type="hidden" name="user_id" value={r.user_id} />
                          <input name="daily_calls" type="number" min={0} defaultValue={c?.daily_calls ?? ''} placeholder={`${t('مكالمات')} (${d.daily_calls})`} className={inputCls} />
                          <input name="daily_visits" type="number" min={0} defaultValue={c?.daily_visits ?? ''} placeholder={`${t('زيارات')} (${d.daily_visits})`} className={inputCls} />
                          <input name="monthly_won" type="number" min={0} defaultValue={c?.monthly_won ?? ''} placeholder={`${t('مبيعات')} (${d.monthly_won})`} className={inputCls} />
                          <SubmitButton variant="secondary">{t('حفظ')}</SubmitButton>
                        </form>
                      </details>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="text-sm text-gray-500">{t('مفيش موظفين عندهم صلاحية إدارة العملاء.')}</p>
          )}
        </Card>

        <div className="space-y-6">
          <Card title={tf(t, 'تنبيهات ({0})', list.length)}>
            <div id="alerts" className="space-y-2">
              {list.map((a, i) => (
                <div key={i} className={`rounded-xl border px-3 py-2.5 text-sm ${a.kind === 'new_uncontacted' ? 'border-red-200 bg-red-50' : a.kind === 'stale_interested' ? 'border-amber-200 bg-amber-50' : 'border-gray-200 bg-gray-50'}`}>
                  <div className="font-semibold">{t(alertLabel[a.kind])}</div>
                  {a.kind === 'many_overdue' ? (
                    <div className="text-gray-700">
                      {a.user_name}: {tf(t, '{0} متابعة متأخرة', a.n ?? 0)} ·{' '}
                      <Link href={`/crm/activity?user=${a.user_id}&show=overdue`} className="text-brand-700 underline">
                        {t('عرض')}
                      </Link>
                    </div>
                  ) : (
                    <div className="text-gray-700">
                      <Link href={`/crm/${a.lead_id}`} className="font-medium text-brand-700 underline">
                        {a.lead_name}
                      </Link>{' '}
                      · {a.user_name ?? t('مش متوزع على حد')} · {t('من')} {ago(a.since, t)}
                    </div>
                  )}
                </div>
              ))}
              {!list.length && <p className="text-sm text-gray-500">{t('مفيش تنبيهات. الفريق ماشي كويس 👌')}</p>}
            </div>
          </Card>

          {manager && (
            <Card title={t('الإعدادات الافتراضية')}>
              <form action={saveDefaults} className="grid grid-cols-2 gap-3">
                <Field label={t('مكالمات في اليوم')}>
                  <input name="daily_calls" type="number" min={0} defaultValue={d.daily_calls} className={inputCls} />
                </Field>
                <Field label={t('زيارات وتجارب في اليوم')}>
                  <input name="daily_visits" type="number" min={0} defaultValue={d.daily_visits} className={inputCls} />
                </Field>
                <Field label={t('مبيعات في الشهر')}>
                  <input name="monthly_won" type="number" min={0} defaultValue={d.monthly_won} className={inputCls} />
                </Field>
                <Field label={t('نبّهني لو عميل جديد ماحدش كلمه بعد (ساعات)')}>
                  <input name="new_lead_alert_hours" type="number" min={1} max={168} defaultValue={d.new_lead_alert_hours} className={inputCls} />
                </Field>
                <Field label={t('نبّهني لو عميل مهتم ماحدش كلمه من (أيام)')}>
                  <input name="stale_interest_days" type="number" min={1} max={90} defaultValue={d.stale_interest_days} className={inputCls} />
                </Field>
                <Field label={t('نبّهني لو متابعات البائع المتأخرة وصلت')}>
                  <input name="overdue_alert_count" type="number" min={1} defaultValue={d.overdue_alert_count} className={inputCls} />
                </Field>
                <div className="col-span-2">
                  <SubmitButton>{t('حفظ الإعدادات')}</SubmitButton>
                </div>
              </form>
            </Card>
          )}
        </div>
      </div>
    </>
  )
}
