import { getT } from '@/lib/i18n'
import Link from 'next/link'
import { Field, Flash, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { login } from '../actions'

export default async function LoginPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  return (
    <>
      <h1 className="mb-4 text-lg font-bold">{t('تسجيل الدخول')}</h1>
      <Flash sp={sp} />
      <form action={login} className="space-y-4">
        <Field label={t('الإيميل')}>
          <input name="email" type="email" required dir="ltr" className={inputCls} />
        </Field>
        <Field label={t('كلمة السر')}>
          <input name="password" type="password" required dir="ltr" className={inputCls} />
        </Field>
        <Link href="/forgot" className="block text-sm font-semibold text-brand-700">
          {t('نسيت كلمة السر؟')}
        </Link>
        <SubmitButton className="w-full">{t('دخول')}</SubmitButton>
      </form>
      <p className="mt-4 text-center text-sm text-gray-600">
        {t('مالكش حساب؟')}{' '}
        <Link href="/signup" className="font-semibold text-brand-700">
          {t('اعمل حساب')}
        </Link>
      </p>
    </>
  )
}
