import { LangSwitch } from '@/components/lang-switch'
import { getLang, getT } from '@/lib/i18n'
import Link from 'next/link'
import { LogoMark, Wordmark } from '@/components/logo'
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getT()
  const lang = await getLang()
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <Link href="/" className="mb-3 inline-flex items-center gap-2.5">
            <LogoMark className="h-11 w-11" />
            <Wordmark lang={lang} className="text-2xl" />
          </Link>
          <div className="mt-1 text-sm text-gray-500">{t('المخزون والحسابات والمبيعات في مكان واحد')}</div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-6">{children}</div>
        <LangSwitch className="mt-4 text-center" />
      </div>
    </main>
  )
}
