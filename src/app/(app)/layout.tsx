import { getLang, getT } from '@/lib/i18n'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { AppShell, type ShellGroup } from '@/components/app-shell'
import { getTheme } from '@/lib/theme'
import { logout } from '../(auth)/actions'

async function switchTenant(fd: FormData) {
  'use server'
  ;(await cookies()).set('tid', String(fd.get('tid')), { path: '/', maxAge: 60 * 60 * 24 * 365 })
  redirect('/dashboard')
}

type Ctx = Awaited<ReturnType<typeof getContext>>
type Item = [href: string, label: string, icon: string, show: (c: Ctx) => boolean]

// القايمة متقسمة مجموعات زي شغل المعرض نفسه
const GROUPS: [title: string | null, items: Item[]][] = [
  [
    null,
    [
      ['/dashboard', 'لوحة التحكم', 'home', (c) => c.allow('dashboard')],
      ['/approvals', 'الموافقات', 'approve', (c) => c.allow('payments', 'post') || c.allow('sales', 'post')],
      ['/calendar', 'التقويم', 'calendar', (c) => c.allow('calendar')],
    ],
  ],
  [
    'المعرض والمبيعات',
    [
      ['/cars', 'العربيات', 'car', (c) => c.allow('cars')],
      ['/crm', 'إدارة العملاء', 'lead', (c) => c.allow('crm')],
      ['/sales', 'المبيعات', 'tag', (c) => c.allow('sales')],
      ['/calculator', 'حاسبة التقسيط', 'calc', () => true],
    ],
  ],
  [
    'المالية',
    [
      ['/payments', 'المقبوضات والمدفوعات', 'cash', (c) => c.allow('payments') || c.allow('payments', 'create')],
      ['/cash-boxes', 'الخزن والبنوك', 'bank', (c) => c.allow('cash_boxes')],
      ['/parties', 'الأطراف وكشوف الحساب', 'contacts', (c) => c.allow('parties')],
      ['/settlements', 'المقاصة', 'swap', (c) => c.allow('settlements')],
      ['/reports', 'التقارير', 'chart', (c) => c.allow('reports')],
    ],
  ],
  [
    'الإدارة',
    [
      ['/users', 'الموظفين والصلاحيات', 'team', (c) => c.allow('users')],
      ['/payroll', 'المرتبات والعمولات', 'wallet', (c) => c.allow('payroll')],
      ['/settings', 'الإعدادات', 'settings', (c) => c.allow('settings')],
    ],
  ],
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
  const groups: ShellGroup[] = GROUPS.map(
    ([title, items]) => [title, items.filter(([, , , show]) => show(ctx)).map(([h, l, i]) => [h, l, i] as const)] as const,
  ).filter(([, items]) => items.length)

  return (
    <AppShell
      tenantName={ctx.tenantName}
      brand={lang === 'en' ? 'Maaradak' : 'معرضك'}
      name={String(me?.full_name || ctx.user.email || '')}
      role={(lang === 'en' ? ctx.roleName?.name_en : ctx.roleName?.name_ar) ?? undefined}
      theme={theme}
      groups={groups}
      pending={pending ?? 0}
      canApprove={ctx.allow('payments', 'post')}
      isPlatformAdmin={!!me?.is_platform_admin}
      logout={logout}
      tenantSwitcher={
        ctx.memberships.length > 1 && (
          <form action={switchTenant} className="mb-4 flex gap-2 px-1">
            <select name="tid" defaultValue={ctx.tenantId} className="w-full rounded-lg border border-white/10 !bg-white/5 px-2 py-1.5 text-sm !text-slate-200">
              {ctx.memberships.map((m) => (
                <option key={m.tenant_id} value={m.tenant_id} className="text-gray-900">
                  {m.tenants?.name}
                </option>
              ))}
            </select>
            <button className="rounded-lg border border-white/10 px-2 text-sm text-slate-300 hover:bg-white/5">{t('تبديل')}</button>
          </form>
        )
      }
    >
      {children}
    </AppShell>
  )
}
