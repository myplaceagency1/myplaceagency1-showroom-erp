import { getLang, getT } from '@/lib/i18n'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { NavLink } from '@/components/nav-link'
import { LangSwitch } from '@/components/lang-switch'
import { ThemeSwitch } from '@/components/theme-switch'
import { getTheme } from '@/lib/theme'
import { logout } from '../(auth)/actions'

async function switchTenant(fd: FormData) {
  'use server'
  ;(await cookies()).set('tid', String(fd.get('tid')), { path: '/', maxAge: 60 * 60 * 24 * 365 })
  redirect('/dashboard')
}

const NAV: [string, string, ((c: Awaited<ReturnType<typeof getContext>>) => boolean)][] = [
  ['/dashboard', 'لوحة التحكم', (c) => c.allow('dashboard')],
  ['/approvals', 'الموافقات', (c) => c.allow('payments', 'post') || c.allow('sales', 'post')],
  ['/cars', 'العربيات', (c) => c.allow('cars')],
  ['/crm', 'إدارة العملاء', (c) => c.allow('crm')],
  ['/calendar', 'التقويم', (c) => c.allow('calendar')],
  ['/parties', 'الأطراف', (c) => c.allow('parties')],
  ['/sales', 'المبيعات', (c) => c.allow('sales')],
  ['/payments', 'المقبوضات والمدفوعات', (c) => c.allow('payments') || c.allow('payments', 'create')],
  ['/settlements', 'المقاصة', (c) => c.allow('settlements')],
  ['/cash-boxes', 'الخزن والبنوك', (c) => c.allow('cash_boxes')],
  ['/payroll', 'المرتبات والعمولات', (c) => c.allow('payroll')],
  ['/calculator', 'حاسبة التقسيط', () => true],
  ['/reports', 'التقارير', (c) => c.allow('reports')],
  ['/users', 'الموظفين', (c) => c.allow('users')],
  ['/settings', 'الإعدادات', (c) => c.allow('settings')],
]

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const t = await getT()
  const ctx = await getContext()
  const lang = await getLang()
  const theme = await getTheme()
  const [{ count: pending }, { data: me }] = await Promise.all([
    ctx.allow('payments', 'post')
      ? ctx.supabase.from('payments').select('id', { count: 'exact', head: true }).eq('tenant_id', ctx.tenantId).eq('status', 'draft')
      : Promise.resolve({ count: 0 }),
    ctx.supabase.from('profiles').select('full_name, is_platform_admin').eq('id', ctx.user.id).single(),
  ])
  return (
    <div className="min-h-screen lg:flex">
      <aside className="border-b border-gray-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-e">
        <div className="flex h-full flex-col p-4">
          <Link href="/dashboard" className="mb-1 text-lg font-bold">
            {ctx.tenantName}
          </Link>
          <div className="mb-4 text-xs text-gray-500">
            {me?.full_name || ctx.user.email} · {lang === 'en' ? ctx.roleName?.name_en : ctx.roleName?.name_ar}
          </div>
          {ctx.memberships.length > 1 && (
            <form action={switchTenant} className="mb-4 flex gap-2">
              <select name="tid" defaultValue={ctx.tenantId} className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm">
                {ctx.memberships.map((m) => (
                  <option key={m.tenant_id} value={m.tenant_id}>
                    {m.tenants?.name}
                  </option>
                ))}
              </select>
              <button className="rounded-lg border border-gray-300 px-2 text-sm">{t('تبديل')}</button>
            </form>
          )}
          <nav className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:block lg:space-y-1">
            {NAV.filter(([, , show]) => show(ctx)).map(([href, label]) => (
              <NavLink key={href} href={href}>
                <span className="flex items-center justify-between gap-2">
                  {t(label)}
                  {href === '/approvals' && (pending ?? 0) > 0 && (
                    <span className="rounded-full bg-red-600 px-2 text-xs text-white">{pending}</span>
                  )}
                </span>
              </NavLink>
            ))}
            {me?.is_platform_admin && <NavLink href="/platform">{t('إدارة المنصة')}</NavLink>}
          </nav>
          <div className="mt-4 space-y-1 border-t border-gray-100 pt-3 lg:mt-auto">
            <NavLink href="/account">{t('حسابي')}</NavLink>
            <LangSwitch />
            <div className="px-1 py-1">
              <ThemeSwitch initial={theme} />
            </div>
            <form action={logout}>
              <button className="w-full rounded-lg px-3 py-2 text-start text-sm text-gray-600 hover:bg-gray-100">{t('تسجيل الخروج')}</button>
            </form>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  )
}
