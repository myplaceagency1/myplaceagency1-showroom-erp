import { getT } from '@/lib/i18n'
import { Field, Flash, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { verifyMfa, logout } from '../actions'

// الخطوة التانية في الدخول: الكود من تطبيق المصادقة
export default async function MfaPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  return (
    <>
      <h1 className="mb-2 text-lg font-bold">{t('كود التأكيد')}</h1>
      <p className="mb-4 text-sm text-gray-600">{t('افتح تطبيق المصادقة على موبايلك واكتب الكود المكوّن من 6 أرقام.')}</p>
      <Flash sp={sp} />
      <form action={verifyMfa} className="space-y-4">
        <Field label={t('الكود')}>
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus dir="ltr" className={inputCls + ' text-center tracking-[0.4em] tabular-nums'} />
        </Field>
        <SubmitButton className="w-full">{t('تأكيد')}</SubmitButton>
      </form>
      <form action={logout} className="mt-3">
        <button className="w-full text-sm text-gray-500 underline">{t('خروج')}</button>
      </form>
      <p className="mt-4 text-xs text-gray-500">{t('ضيّعت الموبايل؟ كلّم مدير المعرض يلغي الخطوة التانية من حسابك.')}</p>
    </>
  )
}
