import { getLang, getT, tf } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Field, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { dbError, flash, str } from '@/lib/form'

async function saveProfile(fd: FormData) {
  'use server'
  const { supabase, user } = await getContext()
  const { error } = await supabase
    .from('profiles')
    .update({ full_name: str(fd, 'full_name') ?? '', phone: str(fd, 'phone'), username: str(fd, 'username')?.toLowerCase() ?? null })
    .eq('id', user.id)
  if (error) flash('/account', 'error', error.message.includes('profiles_username_key') ? 'اسم المستخدم ده مستخدم قبل كده' : dbError(error))
  flash('/account', 'ok', 'اتحفظت بياناتك')
}

async function changePassword(fd: FormData) {
  'use server'
  const { supabase } = await getContext()
  const p = (fd.get('password') as string) ?? ''
  if (p.length < 8) flash('/account', 'error', 'كلمة السر لازم تكون 8 حروف على الأقل')
  if (p !== fd.get('confirm')) flash('/account', 'error', 'كلمتين السر مش زي بعض')
  const { error } = await supabase.auth.updateUser({ password: p })
  if (error) flash('/account', 'error', error.message)
  flash('/account', 'ok', 'اتغيرت كلمة السر')
}

export default async function AccountPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const lang = await getLang()
  const sp = await searchParams
  const { supabase, user, roleName, tenantName } = await getContext()
  const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  return (
    <>
      <PageHeader title={t('حسابي')} subtitle={tf(t, '{0} في {1}', lang === 'en' ? roleName?.name_en : roleName?.name_ar, tenantName)} />
      <Flash sp={sp} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={t('بياناتي')}>
          <form action={saveProfile} className="space-y-4">
            <Field label={t('الإيميل')}>
              <input value={user.email ?? ''} disabled dir="ltr" className={inputCls} />
            </Field>
            <Field label={t('الاسم')}>
              <input name="full_name" defaultValue={p?.full_name ?? ''} className={inputCls} />
            </Field>
            <Field label={t('رقم التليفون')}>
              <input name="phone" dir="ltr" defaultValue={p?.phone ?? ''} className={inputCls} />
            </Field>
            <Field label={t('اسم المستخدم')}>
              <input name="username" dir="ltr" pattern="[a-z0-9_.]{3,32}" defaultValue={p?.username ?? ''} className={inputCls} />
            </Field>
            <SubmitButton variant="secondary">{t('حفظ')}</SubmitButton>
          </form>
        </Card>
        <Card title={t('تغيير كلمة السر')}>
          <form action={changePassword} className="space-y-4">
            <Field label={t('كلمة السر الجديدة')}>
              <input name="password" type="password" minLength={8} required dir="ltr" className={inputCls} />
            </Field>
            <Field label={t('تأكيدها')}>
              <input name="confirm" type="password" minLength={8} required dir="ltr" className={inputCls} />
            </Field>
            <SubmitButton>{t('تغيير')}</SubmitButton>
          </form>
        </Card>
      </div>
    </>
  )
}
