import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getT, tf, tm } from '@/lib/i18n'
import { Badge, Card, Field, Flash, Money, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { annualPrice } from '@/lib/pricing'
import { fmtDate, fmtMoney, today } from '@/lib/format'
import { dbError, flash, num, str } from '@/lib/form'
import { getPlatform, getSubscribers, methodLabel, stateLabel, stateTone, waLink } from '@/lib/platform'

const at = (fd: FormData) => `/platform/tenants/${str(fd, 'id')}`

async function saveContact(fd: FormData) {
  'use server'
  const { supabase } = await getPlatform()
  const { error } = await supabase.from('tenant_admin').upsert({
    tenant_id: str(fd, 'id'), contact_name: str(fd, 'contact_name'), contact_phone: str(fd, 'contact_phone'),
    contact_email: str(fd, 'contact_email'), city: str(fd, 'city'), notes: str(fd, 'notes'), updated_at: new Date().toISOString(),
  })
  if (error) flash(at(fd), 'error', dbError(error))
  flash(at(fd), 'ok', 'بيانات المشترك اتحفظت')
}

async function recordPayment(fd: FormData) {
  'use server'
  const { supabase } = await getPlatform()
  const { error } = await supabase.rpc('platform_record_payment', {
    p_tenant: str(fd, 'id'), p_plan: str(fd, 'plan_id'), p_amount: num(fd, 'amount'), p_months: num(fd, 'months'),
    p_paid_at: str(fd, 'paid_at') ?? today(), p_method: str(fd, 'method') ?? 'cash', p_reference: str(fd, 'reference'), p_notes: null,
  })
  if (error) flash(at(fd), 'error', dbError(error))
  flash(at(fd), 'ok', 'الدفعة اتسجلت والاشتراك اتمد')
}

async function voidPayment(fd: FormData) {
  'use server'
  const { supabase } = await getPlatform()
  const { error } = await supabase.rpc('platform_void_payment', { p_id: str(fd, 'payment_id') })
  if (error) flash(at(fd), 'error', dbError(error))
  flash(at(fd), 'ok', 'الدفعة اتلغت والاشتراك رجع زي ما كان')
}

async function setSubscription(fd: FormData) {
  'use server'
  const { supabase } = await getPlatform()
  const status = str(fd, 'status')
  const trial = str(fd, 'trial_ends_at')
  if (status === 'trial' && !trial) flash(at(fd), 'error', 'اكتب تاريخ نهاية التجربة')
  const { data, error } = await supabase
    .from('tenants')
    .update({ subscription_status: status, plan_id: str(fd, 'plan_id'), ...(status === 'trial' && { trial_ends_at: trial + 'T21:59:59Z' }) })
    .eq('id', str(fd, 'id'))
    .select('id')
  if (error || !data?.length) flash(at(fd), 'error', dbError(error, 'مش مسموح لك بالعملية دي'))
  flash(at(fd), 'ok', 'اتحدث الاشتراك')
}

async function setOwner(fd: FormData) {
  'use server'
  const { supabase } = await getPlatform()
  const { error } = await supabase.rpc('platform_set_owner', { p_tenant: str(fd, 'id'), p_email: str(fd, 'email') ?? '' })
  if (error) flash(at(fd), 'error', dbError(error))
  flash(at(fd), 'ok', 'مالك المعرض اتحدد')
}

const statusLabel = { trial: 'فترة تجريبية', active: 'مشترك', past_due: 'متأخر في الدفع', suspended: 'موقوف', cancelled: 'ملغي' }

export default async function TenantPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const t = await getT()
  const { id } = await params
  const sp = await searchParams
  const { supabase } = await getPlatform()
  const [subs, { data: plans }, { data: pays }] = await Promise.all([
    getSubscribers(),
    supabase.from('plans').select('id, name, monthly_price, annual_discount').order('monthly_price'),
    supabase.from('subscription_payments').select('*, plans(name)').eq('tenant_id', id).order('created_at', { ascending: false }),
  ])
  const s = subs.find((x) => x.id === id)
  if (!s) notFound()
  const last = (pays ?? []).filter((p) => !p.voided_at).sort((a, b) => (a.period_to < b.period_to ? 1 : -1))[0]?.id
  const noOwner = !s.owner_email || s.owner_is_admin
  const phone = s.contact_phone || (noOwner ? null : s.owner_phone)
  const hid = <input type="hidden" name="id" value={id} />
  const row = (label: string, v: React.ReactNode) => (
    <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
      <dt className="text-gray-500">{label}</dt>
      <dd className="text-end font-medium">{v}</dd>
    </div>
  )
  const planOptions = (plans ?? []).map((p) => (
    <option key={p.id} value={p.id}>{t(p.name)} ({tf(t, 'شهري {0}، سنوي {1}', fmtMoney(p.monthly_price), fmtMoney(annualPrice(p.monthly_price, p.annual_discount)))})</option>
  ))

  return (
    <>
      <Link href="/platform/tenants" className="mb-3 inline-flex min-h-10 items-center text-sm font-semibold text-gray-600">{t('كل المشتركين')}</Link>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{s.name} <Badge tone={stateTone[s.state]}>{t(stateLabel[s.state])}</Badge></span>}
        subtitle={s.status === 'trial' ? tf(t, 'التجربة لحد {0}', fmtDate(s.trial_ends_at)) : s.paid_until ? tf(t, 'مدفوع لحد {0}', fmtDate(s.paid_until)) : t('من غير تاريخ انتهاء')}
        actions={phone && <a href={waLink(phone)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-lg border border-gray-300 bg-white px-4 text-sm font-semibold hover:bg-gray-50">{t('كلّمه واتساب')}</a>}
      />
      <Flash sp={sp} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Card title={t('تسجيل دفعة')}>
            <form action={recordPayment} className="grid gap-4 sm:grid-cols-2">
              {hid}
              <Field label={t('الباقة')}>
                <select name="plan_id" required defaultValue={s.plan_id ?? ''} className={inputCls}>
                  <option value="" disabled>{t('اختار الباقة')}</option>
                  {planOptions}
                </select>
              </Field>
              <Field label={t('المدة بالشهور')}>
                <input name="months" type="number" min={1} max={36} defaultValue={1} required className={inputCls} />
              </Field>
              <Field label={t('المبلغ اللي اتدفع (ج.م)')}>
                <input name="amount" inputMode="decimal" required defaultValue={s.price ?? ''} className={inputCls} />
              </Field>
              <Field label={t('تاريخ الدفع')}>
                <input name="paid_at" type="date" max={today()} defaultValue={today()} required className={inputCls} />
              </Field>
              <Field label={t('طريقة الدفع')}>
                <select name="method" className={inputCls}>
                  {Object.entries(tm(t, methodLabel)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label={t('رقم العملية (اختياري)')}>
                <input name="reference" dir="ltr" maxLength={120} className={inputCls} />
              </Field>
              <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                <SubmitButton>{t('سجّل الدفعة')}</SubmitButton>
                <span className="text-xs text-gray-500">{t('المدة بتتضاف على آخر تاريخ مدفوع، والمعرض بيتفتح على طول.')}</span>
              </div>
            </form>
          </Card>

          <Card title={t('سجل المدفوعات')}>
            {!pays?.length && <p className="text-sm text-gray-500">{t('لسه مفيش دفعات للمعرض ده.')}</p>}
            <ul className="-my-3 divide-y divide-gray-100">
              {(pays ?? []).map((p) => (
                <li key={p.id} className={`flex flex-wrap items-center justify-between gap-3 py-3 text-sm ${p.voided_at ? 'text-gray-500 line-through' : ''}`}>
                  <span>
                    <b><Money v={p.amount} /></b> <span className="text-gray-500">{t(methodLabel[p.method])}، {fmtDate(p.paid_at)}</span>
                    <span className="block text-gray-500">{tf(t, 'باقة {0} من {1} لـ {2}', t(p.plans?.name ?? ''), fmtDate(p.period_from), fmtDate(p.period_to))}</span>
                  </span>
                  {p.id === last && (
                    <form action={voidPayment}>
                      {hid}
                      <input type="hidden" name="payment_id" value={p.id} />
                      <SubmitButton variant="danger" confirm={t('تلغي الدفعة دي؟ تاريخ الاشتراك هيرجع زي ما كان قبلها.')}>{t('إلغاء الدفعة')}</SubmitButton>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <Card title={t('بيانات المشترك')}>
            <form action={saveContact} className="grid gap-4 sm:grid-cols-2">
              {hid}
              <Field label={t('المسؤول')}><input name="contact_name" maxLength={120} defaultValue={s.contact_name ?? ''} className={inputCls} /></Field>
              <Field label={t('التليفون')}><input name="contact_phone" type="tel" dir="ltr" maxLength={40} defaultValue={s.contact_phone ?? ''} className={inputCls} /></Field>
              <Field label={t('الإيميل')}><input name="contact_email" type="email" dir="ltr" maxLength={200} defaultValue={s.contact_email ?? ''} className={inputCls} /></Field>
              <Field label={t('المدينة')}><input name="city" maxLength={80} defaultValue={s.city ?? ''} className={inputCls} /></Field>
              <div className="sm:col-span-2">
                <Field label={t('ملاحظات ليك إنت بس')} hint={t('المعرض مش بيشوف البيانات دي.')}>
                  <textarea name="notes" rows={3} maxLength={4000} defaultValue={s.notes ?? ''} className={inputCls} />
                </Field>
              </div>
              <div><SubmitButton variant="secondary">{t('حفظ')}</SubmitButton></div>
            </form>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card title={t('حالة الاشتراك')}>
            <form action={setSubscription} className="space-y-4">
              {hid}
              <Field label={t('الحالة')}>
                <select name="status" defaultValue={s.status} className={inputCls}>
                  {Object.entries(tm(t, statusLabel)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label={t('الباقة')}>
                <select name="plan_id" defaultValue={s.plan_id ?? ''} className={inputCls}>
                  <option value="">{t('من غير باقة')}</option>
                  {planOptions}
                </select>
              </Field>
              <Field label={t('نهاية التجربة')} hint={t('بتتحفظ لو الحالة فترة تجريبية بس.')}>
                <input name="trial_ends_at" type="date" defaultValue={s.trial_ends_at?.slice(0, 10) ?? ''} className={inputCls} />
              </Field>
              <p className="text-xs text-gray-500">{t('الموقوف والملغي بيشوفوا بياناتهم بس ومش بيقدروا يسجلوا حاجة جديدة. مفيش بيانات بتتمسح.')}</p>
              <SubmitButton variant="secondary">{t('حفظ')}</SubmitButton>
            </form>
          </Card>

          <Card title={t('الاستخدام')}>
            <dl className="-my-2 divide-y divide-gray-100">
              {row(t('المستخدمين'), s.max_users ? tf(t, '{0} من {1}', String(s.users), String(s.max_users)) : s.users)}
              {row(t('الفروع'), s.max_branches ? tf(t, '{0} من {1}', String(s.branches), String(s.max_branches)) : s.branches)}
              {row(t('العربيات'), s.cars)}
              {row(t('مبيعات 30 يوم'), s.sales_30d)}
              {row(t('آخر حركة'), fmtDate(s.last_activity))}
              {row(t('اتسجل'), fmtDate(s.created_at))}
              {s.commercial_register && row(t('السجل التجاري'), s.commercial_register)}
              {s.tax_card && row(t('البطاقة الضريبية'), s.tax_card)}
            </dl>
          </Card>

          <Card title={t('مالك المعرض')}>
            {noOwner ? (
              <p className="mb-4 text-sm text-gray-600">{t('المعرض ده مربوط بحسابك إنت. اكتب إيميل المالك، وحسابك هيخرج من المعرض ويفضل للإدارة بس.')}</p>
            ) : (
              <p className="mb-4 text-sm"><b className="block">{s.owner_name}</b><span dir="ltr" className="text-gray-500">{s.owner_email}</span></p>
            )}
            <form action={setOwner} className="space-y-3">
              {hid}
              <Field label={noOwner ? t('إيميل المالك') : t('إضافة مالك تاني')} hint={t('لازم يكون عامل حساب بالإيميل ده الأول.')}>
                <input name="email" type="email" required dir="ltr" className={inputCls} />
              </Field>
              <SubmitButton variant="secondary" confirm={t('الحساب ده هياخد كل صلاحيات المعرض. تكمل؟')}>{t('حدّد المالك')}</SubmitButton>
            </form>
          </Card>
        </div>
      </div>
    </>
  )
}
