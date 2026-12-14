import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Field, Flash, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { dbError, flash, str } from '@/lib/form'
import { headers } from 'next/headers'
import { randomBytes } from 'node:crypto'
import { aiEnabled } from '@/lib/ai/client'
import { adminClient } from '@/lib/supabase/admin'
import { sendDigest } from '@/lib/digest'

const splitList = (v: string | null) =>
  (v ?? '')
    .split(/[\s,،;]+/)
    .map((x) => x.trim())
    .filter(Boolean)

async function saveNotify(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const emails = splitList(str(fd, 'emails'))
  const bad = emails.find((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))
  if (bad) flash('/settings#notify', 'error', `الإيميل ده مش مظبوط: ${bad}`)
  // أرقام واتساب بالصيغة الدولية من غير + (زي 201001234567)
  const numbers = splitList(str(fd, 'whatsapp_numbers')).map((n) => n.replace(/[^0-9]/g, '').replace(/^0(?=1)/, '20'))
  const { error } = await supabase.from('notify_settings').upsert({
    tenant_id: tenantId,
    daily_digest: fd.get('daily_digest') === 'on',
    emails,
    whatsapp_numbers: numbers,
    wa_template: str(fd, 'wa_template'),
    wa_template_lang: str(fd, 'wa_template_lang') ?? 'ar',
    updated_at: new Date().toISOString(),
  })
  if (error) flash('/settings#notify', 'error', dbError(error))
  flash('/settings#notify', 'ok', 'اتحفظت إعدادات التنبيهات')
}

async function testNotify() {
  'use server'
  const { supabase, tenantId, tenantName, allow } = await getContext()
  if (!allow('settings', 'edit')) flash('/settings#notify', 'error', 'مش مسموحلك')
  const db = adminClient()
  if (!db) flash('/settings#notify', 'error', 'لازم SUPABASE_SERVICE_ROLE_KEY في Vercel علشان الإرسال يشتغل')
  const { data: s } = await supabase.from('notify_settings').select('tenant_id, emails, whatsapp_numbers, wa_template, wa_template_lang').eq('tenant_id', tenantId).maybeSingle()
  if (!s || (!s.emails.length && !s.whatsapp_numbers.length)) flash('/settings#notify', 'error', 'احفظ إيميل أو رقم واتساب الأول')
  const r = await sendDigest(db!, s!, tenantName)
  const failed = Object.entries(r).filter(([, v]) => v !== 'sent' && v !== 'skipped')
  if ('skipped' in r && r.skipped) flash('/settings#notify', 'ok', 'مفيش تنبيهات النهارده، فماتبعتش حاجة')
  if (failed.length) flash('/settings#notify', 'error', failed.map(([k, v]) => `${k}: ${v}`).join(' · '))
  flash('/settings#notify', 'ok', 'اتبعت الملخص')
}

async function updateTenant(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase
    .from('tenants')
    .update({ name: str(fd, 'name'), commercial_register: str(fd, 'commercial_register'), tax_card: str(fd, 'tax_card') })
    .eq('id', tenantId)
  if (error) flash('/settings', 'error', dbError(error))
  flash('/settings', 'ok', 'اتحفظت بيانات المعرض')
}

async function addBranch(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase
    .from('branches')
    .insert({ tenant_id: tenantId, name: str(fd, 'name'), address: str(fd, 'address'), phone: str(fd, 'phone') })
  if (error) flash('/settings', 'error', dbError(error))
  flash('/settings', 'ok', 'اتضاف الفرع')
}

async function saveWhatsApp(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase.rpc('save_whatsapp_account', {
    p_tenant: tenantId,
    p_phone_number_id: str(fd, 'phone_number_id') ?? '',
    p_display_phone: str(fd, 'display_phone'),
    p_access_token: str(fd, 'access_token') ?? '',
    p_app_secret: str(fd, 'app_secret') ?? '',
    p_verify_token: str(fd, 'verify_token') ?? randomBytes(16).toString('hex'),
    p_agent_enabled: fd.get('agent_enabled') === 'on',
    p_instructions: str(fd, 'agent_instructions'),
  })
  if (error) flash('/settings#whatsapp', 'error', dbError(error))
  flash('/settings#whatsapp', 'ok', 'اتحفظت إعدادات واتساب')
}

async function removeWhatsApp() {
  'use server'
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase.rpc('delete_whatsapp_account', { p_tenant: tenantId })
  if (error) flash('/settings#whatsapp', 'error', dbError(error))
  flash('/settings#whatsapp', 'ok', 'اتلغى ربط واتساب')
}

export default async function SettingsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  const [{ data: tenant }, { data: branches }] = await Promise.all([
    supabase.from('tenants').select('*').eq('id', tenantId).single(),
    supabase.from('branches').select('*').eq('tenant_id', tenantId).order('created_at'),
  ])
  const { data: waRows } = await supabase.rpc('whatsapp_status', { p_tenant: tenantId })
  const { data: notify } = await supabase.from('notify_settings').select('*').eq('tenant_id', tenantId).maybeSingle()
  const resendKey = !!process.env.RESEND_API_KEY
  const wa = (waRows as { phone_number_id: string; display_phone: string | null; verify_token: string; agent_enabled: boolean; agent_instructions: string | null; has_app_secret: boolean }[] | null)?.[0]
  const h = await headers()
  const webhookUrl = `https://${h.get('x-forwarded-host') ?? h.get('host')}/api/whatsapp/webhook`
  const verifyToken = wa?.verify_token ?? randomBytes(16).toString('hex')
  const serviceKey = !!process.env.SUPABASE_SERVICE_ROLE_KEY
  const owner = allow('settings', 'edit')

  return (
    <>
      <PageHeader title={t('إعدادات النظام')} />
      <Flash sp={sp} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={t('بيانات المعرض')}>
          <form action={updateTenant} className="space-y-4">
            <Field label={t('اسم المعرض')}>
              <input name="name" required defaultValue={tenant?.name} disabled={!owner} className={inputCls} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('السجل التجاري')}>
                <input name="commercial_register" defaultValue={tenant?.commercial_register ?? ''} disabled={!owner} className={inputCls} />
              </Field>
              <Field label={t('البطاقة الضريبية')}>
                <input name="tax_card" defaultValue={tenant?.tax_card ?? ''} disabled={!owner} className={inputCls} />
              </Field>
            </div>
            <p className="text-sm text-gray-500">
              {t('الاشتراك:')} {tenant?.subscription_status === 'trial' ? t('فترة تجريبية') : tenant?.subscription_status}
            </p>
            {owner && <SubmitButton variant="secondary">{t('حفظ')}</SubmitButton>}
          </form>
        </Card>

        <Card title={t('الفروع')}>
          <ul className="mb-4 space-y-1 text-sm">
            {(branches ?? []).map((b) => (
              <li key={b.id}>
                {b.name}
                {b.address && <span className="text-gray-500"> — {b.address}</span>}
              </li>
            ))}
          </ul>
          {allow('settings', 'edit') && (
            <form action={addBranch} className="grid gap-3 border-t border-gray-100 pt-4 sm:grid-cols-3">
              <input name="name" required placeholder={t('اسم الفرع')} className={inputCls} />
              <input name="address" placeholder={t('العنوان')} className={inputCls} />
              <SubmitButton variant="secondary">{t('إضافة فرع')}</SubmitButton>
            </form>
          )}
        </Card>

        <Card title={t('ربط واتساب بيزنس والوكيل الذكي')} className="xl:col-span-2">
          <div id="whatsapp" className="grid gap-6 lg:grid-cols-[1fr_22rem]">
            <form action={saveWhatsApp} className="grid gap-4 sm:grid-cols-2">
              <Field label="Phone number ID">
                <input name="phone_number_id" required defaultValue={wa?.phone_number_id ?? ''} dir="ltr" className={inputCls} disabled={!owner} />
              </Field>
              <Field label={t('رقم الواتساب المعروض')}>
                <input name="display_phone" defaultValue={wa?.display_phone ?? ''} dir="ltr" placeholder="+20 1xx xxx xxxx" className={inputCls} disabled={!owner} />
              </Field>
              <Field label="Access token" hint={wa ? t('متسجل. اكتب واحد جديد بس لو عايز تغيره.') : t('توكن دائم من System User في Meta Business')}>
                <input name="access_token" type="password" autoComplete="off" required={!wa} dir="ltr" className={inputCls} disabled={!owner} />
              </Field>
              <Field label="App secret" hint={wa?.has_app_secret ? t('متسجل. اكتب واحد جديد بس لو عايز تغيره.') : t('للتأكد إن الرسايل جاية من ميتا فعلًا')}>
                <input name="app_secret" type="password" autoComplete="off" dir="ltr" className={inputCls} disabled={!owner} />
              </Field>
              <input type="hidden" name="verify_token" value={verifyToken} />
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" name="agent_enabled" defaultChecked={wa?.agent_enabled ?? true} disabled={!owner} />
                {t('الوكيل الذكي يرد على الرسايل أوتوماتيك')}
              </label>
              <Field label={t('تعليمات للوكيل')} hint={t('مواعيد المعرض، العنوان، طرق الدفع، أي حاجة عايزه يقولها أو مايقولهاش')}>
                <textarea name="agent_instructions" rows={4} defaultValue={wa?.agent_instructions ?? ''} className={inputCls} disabled={!owner} />
              </Field>
              {owner && (
                <div className="flex gap-2 sm:col-span-2">
                  <SubmitButton>{t('حفظ إعدادات واتساب')}</SubmitButton>
                </div>
              )}
            </form>
            <div className="space-y-3 rounded-xl bg-gray-50 p-4 text-sm">
              <div className="font-semibold">{t('في Meta for Developers ← WhatsApp ← Configuration')}</div>
              <div>
                <div className="text-gray-500">Callback URL</div>
                <code className="block break-all rounded bg-white px-2 py-1 text-xs" dir="ltr">
                  {webhookUrl}
                </code>
              </div>
              <div>
                <div className="text-gray-500">Verify token</div>
                <code className="block break-all rounded bg-white px-2 py-1 text-xs" dir="ltr">
                  {verifyToken}
                </code>
                {!wa && <div className="mt-1 text-xs text-gray-500">{t('احفظ الإعدادات الأول عشان التوكن ده يتسجل')}</div>}
              </div>
              <div className="text-gray-600">{t('واشترك في حقل messages.')}</div>
              <ul className="space-y-1 border-t border-gray-200 pt-3 text-xs">
                <li className={aiEnabled() ? 'text-green-700' : 'text-red-700'}>
                  {aiEnabled() ? '✓' : '✗'} ANTHROPIC_API_KEY
                </li>
                <li className={serviceKey ? 'text-green-700' : 'text-red-700'}>
                  {serviceKey ? '✓' : '✗'} SUPABASE_SERVICE_ROLE_KEY
                </li>
                <li className={wa ? 'text-green-700' : 'text-red-700'}>
                  {wa ? '✓' : '✗'} {t('بيانات رقم واتساب')}
                </li>
              </ul>
              {wa && owner && (
                <form action={removeWhatsApp}>
                  <SubmitButton variant="danger" confirm={t('متأكد إنك عايز تلغي ربط واتساب؟')}>
                    {t('إلغاء الربط')}
                  </SubmitButton>
                </form>
              )}
            </div>
          </div>
        </Card>

        <Card title={t('التنبيهات والملخص اليومي')} className="xl:col-span-2">
          <div id="notify" className="grid gap-6 lg:grid-cols-[1fr_20rem]">
            <form action={saveNotify} className="grid gap-4 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
                <input type="checkbox" name="daily_digest" defaultChecked={notify?.daily_digest ?? false} disabled={!owner} />
                {t('ابعت ملخص يومي الصبح بالتنبيهات: الشيكات المستحقة، المستندات المستنية اعتماد، الحجوزات اللي بتخلص، وطلبات الاستيراد الواصلة')}
              </label>
              <Field label={t('الإيميلات (افصل بينهم بفاصلة)')}>
                <input name="emails" dir="ltr" defaultValue={(notify?.emails ?? []).join(', ')} className={inputCls} placeholder="owner@showroom.com" disabled={!owner} />
              </Field>
              <Field label={t('أرقام واتساب (افصل بينهم بفاصلة)')}>
                <input name="whatsapp_numbers" dir="ltr" defaultValue={(notify?.whatsapp_numbers ?? []).join(', ')} className={inputCls} placeholder="01001234567" disabled={!owner} />
              </Field>
              <Field label={t('اسم قالب واتساب المعتمد (اختياري)')}>
                <input name="wa_template" dir="ltr" defaultValue={notify?.wa_template ?? ''} className={inputCls} placeholder="daily_summary" disabled={!owner} />
              </Field>
              <Field label={t('لغة القالب')}>
                <input name="wa_template_lang" dir="ltr" defaultValue={notify?.wa_template_lang ?? 'ar'} className={inputCls} disabled={!owner} />
              </Field>
              {owner && (
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  <SubmitButton>{t('حفظ إعدادات التنبيهات')}</SubmitButton>
                </div>
              )}
            </form>
            <div className="space-y-3 rounded-xl bg-gray-50 p-4 text-sm">
              <p className="text-gray-600">{t('جرس التنبيهات فوق بيشتغل لكل موظف حسب صلاحياته من غير أي إعداد. الملخص اليومي بيتبعت الساعة 6:43 الصبح بتوقيت القاهرة.')}</p>
              <p className="text-gray-600">{t('واتساب بيمنع إن المعرض يبدأ رسالة من غير قالب معتمد من Meta. اعمل قالب فيه متغير واحد {{1}} وحط اسمه هنا.')}</p>
              <ul className="space-y-1 border-t border-gray-200 pt-3 text-xs">
                <li className={resendKey ? 'text-green-700' : 'text-red-700'}>
                  {resendKey ? '✓' : '✗'} RESEND_API_KEY {t('(للإيميل)')}
                </li>
                <li className={serviceKey ? 'text-green-700' : 'text-red-700'}>
                  {serviceKey ? '✓' : '✗'} SUPABASE_SERVICE_ROLE_KEY
                </li>
                <li className={notify?.last_sent_at ? 'text-green-700' : 'text-gray-500'}>
                  {notify?.last_sent_at ? `✓ ${t('آخر إرسال')} ${new Date(notify.last_sent_at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })}` : t('لسه ماتبعتش ملخص')}
                </li>
              </ul>
              {owner && notify && (
                <form action={testNotify}>
                  <SubmitButton variant="secondary">{t('ابعت ملخص تجريبي دلوقتي')}</SubmitButton>
                </form>
              )}
            </div>
          </div>
        </Card>
      </div>
    </>
  )
}
