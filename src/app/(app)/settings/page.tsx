import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Field, Flash, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { dbError, flash, str } from '@/lib/form'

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

export default async function SettingsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  const [{ data: tenant }, { data: branches }] = await Promise.all([
    supabase.from('tenants').select('*').eq('id', tenantId).single(),
    supabase.from('branches').select('*').eq('tenant_id', tenantId).order('created_at'),
  ])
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

      </div>
    </>
  )
}
