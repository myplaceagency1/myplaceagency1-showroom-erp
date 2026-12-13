import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Field, Flash, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { dbError, flash, str } from '@/lib/form'
import { headers } from 'next/headers'
import { randomBytes } from 'node:crypto'
import { aiEnabled } from '@/lib/ai/client'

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
      </div>
    </>
  )
}
