import { getT } from '@/lib/i18n'
import Link from 'next/link'

export default async function NotFound() {
  const t = await getT()
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-2xl font-bold">{t('الصفحة دي مش موجودة')}</h1>
      <p className="text-sm text-gray-500">{t('يمكن الرابط غلط، أو البيان ده تبع معرض تاني.')}</p>
      <Link href="/dashboard" className="font-semibold text-brand-700">
        {t('رجوع للوحة التحكم')}
      </Link>
    </main>
  )
}
