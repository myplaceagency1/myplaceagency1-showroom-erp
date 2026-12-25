import Link from 'next/link'
import { getT } from '@/lib/i18n'
import { getTheme } from '@/lib/theme'
import { getPlatform } from '@/lib/platform'
import { LangSwitch } from '@/components/lang-switch'
import { ThemeSwitch } from '@/components/theme-switch'
import { PlatformBar, PlatformSide } from '@/components/platform-nav'
import { logout } from '../(auth)/actions'

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const t = await getT()
  const { supabase, name } = await getPlatform()
  const [theme, { count }] = await Promise.all([
    getTheme(),
    supabase.from('demo_requests').select('id', { count: 'exact', head: true }).eq('status', 'new'),
  ])
  const main = [
    { href: '/platform', label: t('نظرة عامة'), icon: 'home' },
    { href: '/platform/tenants', label: t('المشتركين'), icon: 'contacts' },
    { href: '/platform/payments', label: t('المدفوعات'), icon: 'cash' },
    { href: '/platform/plans', label: t('الباقات'), icon: 'tag' },
    { href: '/platform/requests', label: t('الطلبات'), icon: 'inbox', badge: count ?? 0 },
  ]
  const more = [
    { href: '/platform/bulletin', label: t('نشرة السوق'), icon: 'chart' },
    { href: '/platform/account', label: t('حسابي'), icon: 'user' },
  ]
  const signOut = (
    <form action={logout}>
      <button className="min-h-11 w-full rounded-lg px-3 text-start text-sm font-medium text-gray-600 hover:bg-gray-50">{t('تسجيل الخروج')}</button>
    </form>
  )
  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto border-e border-gray-200 bg-white p-4 lg:flex">
        <Link href="/platform" className="mb-6 block px-3">
          <span className="block text-lg font-bold">{t('إدارة المنصة')}</span>
          <span className="block truncate text-xs text-gray-500">{name}</span>
        </Link>
        <PlatformSide items={main} />
        <div className="my-4 border-t border-gray-100" />
        <PlatformSide items={more} />
        <div className="mt-auto space-y-2 pt-6">
          <ThemeSwitch initial={theme} />
          <LangSwitch />
          {signOut}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 lg:hidden">
          <span className="font-bold">{t('إدارة المنصة')}</span>
          <details className="relative">
            <summary className="flex min-h-11 cursor-pointer list-none items-center rounded-lg px-3 text-sm font-semibold hover:bg-gray-50">{t('المزيد')}</summary>
            <div className="absolute end-0 top-full z-40 w-60 rounded-xl border border-gray-200 bg-white p-2 shadow-xl">
              <PlatformSide items={more} />
              <div className="px-1 py-2"><ThemeSwitch initial={theme} /></div>
              <LangSwitch />
              {signOut}
            </div>
          </details>
        </header>
        <main className="mx-auto max-w-6xl p-4 pb-28 sm:p-6 sm:pb-28 lg:p-8">{children}</main>
      </div>
      <PlatformBar items={main} label={t('إدارة المنصة')} />
    </div>
  )
}
