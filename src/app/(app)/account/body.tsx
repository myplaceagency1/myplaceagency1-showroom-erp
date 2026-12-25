import { getT } from '@/lib/i18n'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Card, Field, Flash, PageHeader, inputCls } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { ThemeSwitch } from '@/components/theme-switch'
import { LangSwitch } from '@/components/lang-switch'
import { getTheme } from '@/lib/theme'
import { dbError, flash, str } from '@/lib/form'
import { TwoFactor } from './two-factor'

async function me() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  return { supabase, user }
}

// نفس الشاشة للموظف في المعرض ولأدمن المنصة
const backTo = (fd: FormData) => (fd.get('back') === '/platform/account' ? '/platform/account' : '/account')

async function saveProfile(fd: FormData) {
  'use server'
  const { supabase, user } = await me()
  const { error } = await supabase
    .from('profiles')
    .update({ full_name: str(fd, 'full_name') ?? '', phone: str(fd, 'phone'), username: str(fd, 'username')?.toLowerCase() ?? null })
    .eq('id', user.id)
  if (error) flash(backTo(fd), 'error', error.message.includes('profiles_username_key') ? 'اسم المستخدم ده مستخدم قبل كده' : dbError(error))
  flash(backTo(fd), 'ok', 'اتحفظت بياناتك')
}

async function changePassword(fd: FormData) {
  'use server'
  const { supabase } = await me()
  const p = (fd.get('password') as string) ?? ''
  if (p.length < 8) flash(backTo(fd), 'error', 'كلمة السر لازم تكون 8 حروف على الأقل')
  if (p !== fd.get('confirm')) flash(backTo(fd), 'error', 'كلمتين السر مش زي بعض')
  const { error } = await supabase.auth.updateUser({ password: p, data: { must_change_password: false } })
  if (error) flash(backTo(fd), 'error', error.message)
  flash(backTo(fd), 'ok', 'اتغيرت كلمة السر')
}

export async function AccountBody({ sp, back, subtitle }: { sp: Record<string, string | undefined>; back: string; subtitle: string }) {
  const t = await getT()
  const theme = await getTheme()
  const { supabase, user } = await me()
  const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  const { data: factors } = await supabase.auth.mfa.listFactors()
  const mfaOn = (factors?.totp ?? []).some((f) => f.status === 'verified')
  const mfaTxt = {
    about: t('بعد كلمة السر، السيستم هيطلب كود من 6 أرقام بيتغير كل 30 ثانية في تطبيق على موبايلك. لو حد عرف كلمة السر بتاعتك مش هيقدر يدخل من غير الموبايل.'),
    status: t('الحالة'), on: t('شغال'), off: t('مقفول'),
    turnOn: t('تشغيل الدخول بخطوتين'), turnOff: t('إلغاء الدخول بخطوتين'),
    step1: t('نزّل Google Authenticator أو Microsoft Authenticator على موبايلك.'),
    step2: t('من التطبيق اختار إضافة حساب، وصوّر الكود ده.'),
    step3: t('اكتب الـ 6 أرقام اللي هتظهر في التطبيق.'),
    qrAlt: t('كود QR للتطبيق'), manual: t('مش عارف تصوّر؟ اكتب المفتاح ده في التطبيق:'),
    code: t('الكود'), confirm: t('تأكيد وتشغيل'), cancel: t('إلغاء'),
    done: t('تمام. من المرة الجاية هيطلب منك الكود بعد كلمة السر.'),
    sureOff: t('متأكد إنك عايز تلغي الدخول بخطوتين؟ حسابك هيبقى محمي بكلمة السر بس.'), offDone: t('اتلغى.'),
  }
  return (
    <>
      <PageHeader title={t('حسابي')} subtitle={subtitle} />
      <Flash sp={sp} />
      {sp.reset ? (
        <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
          {t('اكتب كلمة السر الجديدة في «تغيير كلمة السر» تحت.')}
        </p>
      ) : null}
      {sp.force ? (
        <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
          {t('دي كلمة سر مؤقتة من المعرض. اختار كلمة سر خاصة بيك عشان تكمل.')}
        </p>
      ) : null}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={t('بياناتي')}>
          <form action={saveProfile} className="space-y-4">
            <input type="hidden" name="back" value={back} />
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
            <input type="hidden" name="back" value={back} />
            <Field label={t('كلمة السر الجديدة')}>
              <input name="password" type="password" minLength={8} required dir="ltr" className={inputCls} />
            </Field>
            <Field label={t('تأكيدها')}>
              <input name="confirm" type="password" minLength={8} required dir="ltr" className={inputCls} />
            </Field>
            <SubmitButton>{t('تغيير')}</SubmitButton>
          </form>
        </Card>
        <Card title={t('الدخول بخطوتين')}>
          <TwoFactor on={mfaOn} txt={mfaTxt} inputCls={inputCls} />
        </Card>
        <Card title={t('شكل الواجهة واللغة')}>
          <div className="space-y-4">
            <div>
              <span className="mb-1 block text-sm font-medium text-gray-700">{t('الألوان')}</span>
              <ThemeSwitch initial={theme} />
              <span className="mt-1 block text-xs text-gray-500">{t('"زي الجهاز" بيمشي على إعداد الموبايل أو الكمبيوتر بتاعك')}</span>
            </div>
            <div>
              <span className="mb-1 block text-sm font-medium text-gray-700">{t('اللغة')}</span>
              <div className="rounded-lg border border-gray-200">
                <LangSwitch />
              </div>
            </div>
          </div>
        </Card>
      </div>
    </>
  )
}
