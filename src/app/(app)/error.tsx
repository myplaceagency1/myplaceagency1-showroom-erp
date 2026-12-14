'use client'

import Link from 'next/link'
import { useT } from '@/components/i18n-client'
import { NavIcon } from '@/components/nav-icon'

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT()
  return (
    <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-gray-200 bg-white p-8 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-red-50 text-red-600">
        <NavIcon name="alert" />
      </span>
      <h1 className="mt-4 text-lg font-bold">{t('حصلت مشكلة وإحنا بنحمل الصفحة.')}</h1>
      <p className="mt-1 text-sm text-gray-500">{t('بياناتك سليمة. جرّب تاني، ولو المشكلة فضلت ابعت الكود ده للدعم.')}</p>
      {error.digest && <code className="mt-3 inline-block rounded bg-gray-100 px-2 py-1 text-xs text-gray-600" dir="ltr">{error.digest}</code>}
      <div className="mt-5 flex justify-center gap-2">
        <button onClick={reset} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
          {t('حاول تاني')}
        </button>
        <Link href="/dashboard" className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-50">
          {t('رجوع للوحة التحكم')}
        </Link>
      </div>
    </div>
  )
}
