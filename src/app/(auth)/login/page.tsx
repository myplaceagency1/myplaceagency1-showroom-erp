import Link from 'next/link'
import { Field, Flash, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { login } from '../actions'

export default async function LoginPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  return (
    <>
      <h1 className="mb-4 text-lg font-bold">تسجيل الدخول</h1>
      <Flash sp={sp} />
      <form action={login} className="space-y-4">
        <Field label="الإيميل">
          <input name="email" type="email" required dir="ltr" className={inputCls} />
        </Field>
        <Field label="كلمة السر">
          <input name="password" type="password" required dir="ltr" className={inputCls} />
        </Field>
        <SubmitButton className="w-full">دخول</SubmitButton>
      </form>
      <p className="mt-4 text-center text-sm text-gray-600">
        مالكش حساب؟{' '}
        <Link href="/signup" className="font-semibold text-brand-700">
          اعمل حساب
        </Link>
      </p>
    </>
  )
}
