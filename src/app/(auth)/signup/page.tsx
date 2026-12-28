import { getT } from '@/lib/i18n'
import Link from 'next/link'
import { Field, Flash, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { signup } from '../actions'

export default async function SignupPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  return (
    <>
      <h1 className="mb-4 text-lg font-bold">{t('حساب جديد')}</h1>
      <Flash sp={sp} />
      <form action={signup} className="space-y-4">
        <Field label={t('الاسم')}>
          <input name="full_name" required className={inputCls} />
        </Field>
        <Field label={t('رقم الموبايل / واتساب')}>
          <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={20} dir="ltr" className={inputCls} />
        </Field>
        <Field label={t('الإيميل')}>
          <input name="email" type="email" required dir="ltr" className={inputCls} />
        </Field>
        <Field label={t('كلمة السر')} hint={t('8 حروف على الأقل')}>
          <input name="password" type="password" minLength={8} required dir="ltr" className={inputCls} />
        </Field>
        <SubmitButton className="w-full">{t('إنشاء الحساب')}</SubmitButton>
      </form>
      <p className="mt-4 text-center text-sm text-gray-600">
        {t('عندك حساب؟')}{' '}
        <Link href="/login" className="font-semibold text-brand-700">
          {t('سجل دخول')}
        </Link>
      </p>
    </>
  )
}
