import Link from 'next/link'
import { Field, Flash, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { signup } from '../actions'

export default async function SignupPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  return (
    <>
      <h1 className="mb-4 text-lg font-bold">حساب جديد</h1>
      <Flash sp={sp} />
      <form action={signup} className="space-y-4">
        <Field label="الاسم">
          <input name="full_name" required className={inputCls} />
        </Field>
        <Field label="الإيميل">
          <input name="email" type="email" required dir="ltr" className={inputCls} />
        </Field>
        <Field label="كلمة السر" hint="8 حروف على الأقل">
          <input name="password" type="password" minLength={8} required dir="ltr" className={inputCls} />
        </Field>
        <SubmitButton className="w-full">إنشاء الحساب</SubmitButton>
      </form>
      <p className="mt-4 text-center text-sm text-gray-600">
        عندك حساب؟{' '}
        <Link href="/login" className="font-semibold text-brand-700">
          سجل دخول
        </Link>
      </p>
    </>
  )
}
