import Link from 'next/link'
import { getT } from '@/lib/i18n'
import { LogoMark } from '@/components/logo'

export default async function NotFound() {
  const t = await getT()
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <LogoMark className="h-14 w-14" />
      <div className="text-6xl font-extrabold tracking-tight text-gray-300 tabular-nums">404</div>
      <h1 className="text-2xl font-bold">{t('الصفحة دي مش موجودة')}</h1>
      <p className="max-w-sm text-sm text-gray-500">{t('يمكن الرابط غلط، أو البيان ده تبع معرض تاني.')}</p>
      <div className="mt-2 flex gap-2">
        <Link href="/dashboard" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
          {t('رجوع للوحة التحكم')}
        </Link>
        <Link href="/" className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-50">
          {t('الصفحة الرئيسية')}
        </Link>
      </div>
    </main>
  )
}
