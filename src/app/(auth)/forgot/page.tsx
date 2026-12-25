import { getT } from '@/lib/i18n'
import Link from 'next/link'
import { Field, Flash, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { requestReset } from '../actions'

export default async function ForgotPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  return (
    <>
      <h1 className="mb-4 text-lg font-bold">{t('نسيت كلمة السر؟')}</h1>
      <Flash sp={sp} />
      <form action={requestReset} className="space-y-4">
        <Field label={t('الإيميل')}>
          <input name="email" type="email" required dir="ltr" autoComplete="email" className={inputCls} />
        </Field>
        <SubmitButton className="w-full">{t('ابعت رابط التغيير')}</SubmitButton>
      </form>
      <p className="mt-4 text-center text-sm">
        <Link href="/login" className="font-semibold text-brand-700">
          {t('رجوع لتسجيل الدخول')}
        </Link>
      </p>
    </>
  )
}
