import Link from 'next/link'
import { getT, tf } from '@/lib/i18n'
import { NavLink } from '@/components/nav-link'
import { NavIcon } from '@/components/nav-icon'
import { LangSwitch } from '@/components/lang-switch'
import { ThemeSwitch } from '@/components/theme-switch'
import type { Theme } from '@/lib/theme'
import { Assistant } from '@/components/assistant'
import { aiEnabled } from '@/lib/ai/client'
import { LogoMark } from '@/components/logo'
import { CommandPalette } from '@/components/command-palette'
import { NotificationBell } from '@/components/notification-bell'

export type ShellGroup = readonly [title: string | null, items: (readonly [href: string, label: string, icon: string])[]]

/** هيكل السيستم: قايمة جانبية غامقة متقسمة مجموعات + شريط علوي فيه المستخدم */
export async function AppShell({
  children,
  tenantName,
  brand,
  name,
  role,
  theme,
  groups,
  pending,
  canApprove,
  isPlatformAdmin,
  tenantSwitcher,
  logout,
}: {
  children: React.ReactNode
  tenantName: string
  brand: string
  name: string
  role?: string
  theme: Theme
  groups: ShellGroup[]
  pending: number
  canApprove: boolean
  isPlatformAdmin: boolean
  tenantSwitcher?: React.ReactNode
  logout: () => Promise<void>
}) {
  const t = await getT()
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
  return (
    <div className="min-h-screen lg:flex">
      <input id="nav-toggle" type="checkbox" className="peer hidden" />
      {/* خلفية غامقة ورا القايمة على الموبايل */}
      <label htmlFor="nav-toggle" className="fixed inset-0 z-40 hidden bg-black/50 peer-checked:block lg:hidden" aria-hidden />

      <aside className="fixed inset-y-0 start-0 z-50 w-72 -translate-x-full overflow-y-auto bg-[#0d1117] text-slate-300 transition-transform peer-checked:translate-x-0 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:translate-x-0 rtl:translate-x-full rtl:peer-checked:translate-x-0 lg:rtl:translate-x-0">
        <div className="flex min-h-full flex-col px-3 py-4">
          <Link href="/dashboard" className="mb-5 flex items-center gap-3 px-2">
            <LogoMark className="h-10 w-10 shrink-0 drop-shadow-[0_6px_14px_rgba(238,27,49,.3)]" />
            <span className="min-w-0">
              <span className="block truncate font-bold text-white">{tenantName}</span>
              <span className="block text-xs text-slate-500">{brand}</span>
            </span>
          </Link>

          {tenantSwitcher}

          <nav className="flex-1 space-y-5">
            {groups.map(([title, items]) => (
              <div key={title ?? 'main'}>
                {title && <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wide text-slate-500">{t(title)}</div>}
                <div className="space-y-0.5">
                  {items.map(([href, label, icon]) => (
                    <NavLink key={href} href={href} icon={icon} badge={href === '/approvals' ? pending : 0}>
                      {t(label)}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
            {isPlatformAdmin && (
              <div>
                <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wide text-slate-500">{t('المنصة')}</div>
                <NavLink href="/platform" icon="globe">
                  {t('إدارة المنصة')}
                </NavLink>
                <NavLink href="/platform/bulletin" icon="tag">
                  {t('إدارة نشرة السوق')}
                </NavLink>
              </div>
            )}
          </nav>

          <div className="mt-6 border-t border-white/5 pt-3">
            <NavLink href="/account" icon="user">
              {t('حسابي')}
            </NavLink>
            <form action={logout}>
              <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 hover:bg-white/5 hover:text-white">
                <NavIcon name="logout" className="h-5 w-5 text-slate-500 rtl:rotate-180" />
                {t('تسجيل الخروج')}
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* الشريط العلوي */}
        <header className="sticky top-0 z-30 border-b border-gray-200 bg-[var(--surface)]/85 backdrop-blur-md print:hidden">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <label htmlFor="nav-toggle" className="grid h-10 w-10 cursor-pointer place-items-center rounded-xl text-gray-600 hover:bg-gray-100 lg:hidden" aria-label={t('القايمة')}>
              <NavIcon name="menu" />
            </label>
            <div className="hidden min-w-0 sm:block">
              <div className="truncate text-sm font-semibold">{tf(t, 'أهلًا {0}', name.split(/\s+/)[0] ?? '')}</div>
              <div className="text-xs text-gray-500">{t('إليك اللي بيحصل في المعرض النهارده')}</div>
            </div>
            <div className="ms-auto flex items-center gap-1.5 sm:gap-2">
              <CommandPalette
                pages={groups.flatMap(([g, items]) => items.map(([href, label, icon]) => ({ href, label: t(label), icon, group: g ? t(g) : '' })))}
                labels={{
                  placeholder: t('دوّر على صفحة أو عربية أو عميل…'),
                  pages: t('صفحة'),
                  car: t('عربية'),
                  party: t('عميل/مورد'),
                  lead: t('عميل محتمل'),
                  none: t('مفيش نتايج'),
                  button: t('بحث سريع'),
                  hint: t('↑ ↓ للتنقل · Enter للفتح · Esc للقفل'),
                }}
              />
              <NotificationBell labels={{ title: t('التنبيهات'), empty: t('مفيش حاجة محتاجة انتباهك دلوقتي.'), markAll: t('اعتبرهم اتقروا'), button: t('التنبيهات') }} />
              <div className="hidden md:block">
                <ThemeSwitch initial={theme} compact />
              </div>
              <LangSwitch className="hidden md:block" />
              {canApprove && (
                <Link href="/approvals" className="relative grid h-10 w-10 place-items-center rounded-xl text-gray-600 hover:bg-gray-100" aria-label={t('الموافقات')}>
                  <NavIcon name="bell" />
                  {pending > 0 && (
                    <span className="absolute top-1.5 end-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-ignite-500 px-1 text-[10px] font-bold text-white">{pending}</span>
                  )}
                </Link>
              )}
              <details className="relative">
                <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-gray-100">
                  <span className="hidden text-end sm:block">
                    <span className="block max-w-40 truncate text-sm font-semibold">{name}</span>
                    <span className="block text-xs text-gray-500">{role}</span>
                  </span>
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">{initials || '؟'}</span>
                </summary>
                <div className="absolute end-0 top-full z-50 mt-2 w-60 rounded-2xl border border-gray-200 bg-white p-2 shadow-xl">
                  <div className="border-b border-gray-100 px-3 py-2 text-sm">
                    <div className="truncate font-semibold">{name}</div>
                    <div className="text-xs text-gray-500">{role} · {tenantName}</div>
                  </div>
                  <Link href="/account" className="mt-1 block rounded-lg px-3 py-2 text-sm hover:bg-gray-100">
                    {t('حسابي')}
                  </Link>
                  <div className="px-3 py-2 md:hidden">
                    <ThemeSwitch initial={theme} />
                  </div>
                  <LangSwitch className="md:hidden" />
                  <form action={logout}>
                    <button className="w-full rounded-lg px-3 py-2 text-start text-sm text-red-700 hover:bg-red-50">{t('تسجيل الخروج')}</button>
                  </form>
                </div>
              </details>
            </div>
          </div>
        </header>
        <main className="p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-24">{children}</main>
        <Assistant enabled={aiEnabled()} />
      </div>
    </div>
  )
}
