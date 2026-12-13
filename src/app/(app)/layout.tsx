import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { roleLabel } from '@/lib/labels'
import { NavLink } from '@/components/nav-link'
import { logout } from '../(auth)/actions'

async function switchTenant(fd: FormData) {
  'use server'
  ;(await cookies()).set('tid', String(fd.get('tid')), { path: '/', maxAge: 60 * 60 * 24 * 365 })
  redirect('/dashboard')
}

const NAV = [
  ['/dashboard', 'لوحة التحكم'],
  ['/cars', 'العربيات'],
  ['/crm', 'إدارة العملاء'],
  ['/parties', 'الأطراف'],
  ['/sales', 'المبيعات'],
  ['/payments', 'المقبوضات والمدفوعات'],
  ['/settlements', 'المقاصة'],
  ['/cash-boxes', 'الخزن والبنوك'],
  ['/reports', 'التقارير'],
  ['/settings', 'الإعدادات'],
] as const

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getContext()
  return (
    <div className="min-h-screen lg:flex">
      <aside className="border-b border-gray-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-l">
        <div className="flex h-full flex-col p-4">
          <Link href="/dashboard" className="mb-1 text-lg font-bold">
            {ctx.tenantName}
          </Link>
          <div className="mb-4 text-xs text-gray-500">
            {ctx.user.email} · {roleLabel[ctx.role]}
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
              <button className="rounded-lg border border-gray-300 px-2 text-sm">تبديل</button>
            </form>
          )}
          <nav className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:block lg:space-y-1">
            {NAV.map(([href, label]) => (
              <NavLink key={href} href={href}>
                {label}
              </NavLink>
            ))}
          </nav>
          <form action={logout} className="mt-4 lg:mt-auto">
            <button className="w-full rounded-lg px-3 py-2 text-right text-sm text-gray-600 hover:bg-gray-100">تسجيل الخروج</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  )
}
