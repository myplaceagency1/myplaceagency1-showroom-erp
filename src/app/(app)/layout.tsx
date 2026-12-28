import { getLang, getT } from '@/lib/i18n'
import { Suspense } from 'react'
import { cookies } from 'next/headers'
import { TopLoader } from '@/components/top-loader'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { AppShell, type ShellGroup } from '@/components/app-shell'
import type { NavEntry } from '@/components/side-nav'
import { FAMILIES } from '@/lib/nav-families'
import { SubscriptionNotice } from '@/components/subscription-notice'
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
      ['/approvals', 'اعتماد المستندات', 'approve', (c) => c.allow('payments', 'post') || c.allow('sales', 'post')],
      ['/calendar', 'التقويم والمواعيد', 'calendar', (c) => c.allow('calendar')],
      ['/bulletin', 'نشرة السوق والأسعار', 'tag', () => true],
    ],
  ],
  [
    'المخزون',
    [
      ['/cars', 'مخزون السيارات', 'car', (c) => c.allow('cars')],
      ['/cars/consignment', 'مخزون الأمانات', 'contacts', (c) => c.allow('cars')],
      ['/imports', 'استيراد حسب الطلب', 'globe', (c) => c.allow('cars')],
    ],
  ],
  [
    'المبيعات',
    [
      ['/sales', 'فواتير المبيعات', 'invoice', (c) => c.allow('sales')],
      ['/installments', 'أقساط العملاء', 'clock', (c) => c.allow('sales') || c.allow('payments')],
      ['/calculator', 'حاسبة التقسيط', 'calc', () => true],
    ],
  ],
  [
    'العملاء وفريق المبيعات',
    [
      ['/crm', 'العملاء المحتملين', 'lead', (c) => c.allow('crm')],
      ['/crm/followups', 'المتابعات', 'clock', (c) => c.allow('crm')],
      ['/crm/activity', 'نشاط فريق المبيعات', 'activity', (c) => c.allow('crm')],
      ['/crm/targets', 'الأهداف والتنبيهات', 'target', (c) => c.allow('crm')],
    ],
  ],
  [
    'الخزينة والبنوك',
    [
      ['/payments', 'سندات القبض والصرف', 'cash', (c) => c.allow('payments') || c.allow('payments', 'create')],
      ['/cash-boxes', 'الخزائن والحسابات البنكية', 'bank', (c) => c.allow('cash_boxes')],
      ['/cheques', 'الشيكات', 'cheque', (c) => c.allow('payments') || c.allow('cash_boxes')],
      ['/finance', 'رأس المال والعهد والسلف', 'wallet', (c) => c.allow('cash_boxes') || c.allow('payments', 'create')],
      ['/settlements', 'المقاصات', 'swap', (c) => c.allow('settlements')],
    ],
  ],
  [
    'الحسابات العامة',
    [
      ['/accounting/accounts', 'دليل الحسابات', 'tree', (c) => c.allow('accounting')],
      ['/accounting/journal', 'القيود اليومية', 'journal', (c) => c.allow('accounting')],
      ['/accounting/ledger', 'دفتر الأستاذ', 'book', (c) => c.allow('accounting')],
      ['/accounting/trial-balance', 'ميزان المراجعة', 'scale', (c) => c.allow('accounting')],
      ['/accounting/expenses', 'تحليل المصروفات', 'chart', (c) => c.allow('accounting') || c.allow('reports')],
      ['/accounting/balance-sheet', 'الميزانية العمومية', 'scale', (c) => c.allow('accounting')],
      ['/accounting/assets', 'الأصول الثابتة', 'wallet', (c) => c.allow('accounting')],
      ['/accounting/reconcile', 'تسوية البنك', 'bank', (c) => c.allow('accounting')],
      ['/accounting/import', 'قيد يدوي ورفع من إكسيل', 'upload', (c) => c.allow('accounting', 'create')],
      ['/parties', 'حسابات العملاء والموردين', 'contacts', (c) => c.allow('parties')],
      ['/reports', 'القوائم المالية والتقارير', 'chart', (c) => c.allow('reports')],
    ],
  ],
  [
    'شؤون الموظفين',
    [
      ['/users', 'الموظفين والصلاحيات', 'team', (c) => c.allow('users')],
      ['/payroll', 'الرواتب والعمولات', 'wallet', (c) => c.allow('payroll')],
      ['/tasks', 'المهام', 'approve', () => true],
      ['/attendance', 'الحضور والانصراف', 'clock', () => true],
      ['/leave', 'الإجازات', 'calendar', () => true],
      ['/chat', 'دردشة الفريق', 'contacts', () => true],
    ],
  ],
  [
    'النظام',
    [
      ['/settings', 'إعدادات النظام', 'settings', (c) => c.allow('settings')],
      ['/audit', 'سجل الحركات', 'clock', (c) => c.allow('users', 'edit')],
    ],
  ],
]

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const t = await getT()
  const ctx = await getContext()
  const lang = await getLang()
  const theme = await getTheme()
  const [{ count: pending }, { data: me }, { data: sub }] = await Promise.all([
    ctx.allow('payments', 'post')
      ? ctx.supabase.from('payments').select('id', { count: 'exact', head: true }).eq('tenant_id', ctx.tenantId).eq('status', 'draft')
      : Promise.resolve({ count: 0 }),
    ctx.supabase.from('profiles').select('full_name').eq('id', ctx.user.id).single(),
    ctx.supabase.rpc('my_subscription', { p_tenant: ctx.tenantId }),
  ])
  const groups: ShellGroup[] = GROUPS.map(
    ([title, items]) => [title, items.filter(([, , , show]) => show(ctx)).map(([h, l, i]) => [h, l, i] as const)] as const,
  ).filter(([, items]) => items.length)

  // بند واحد لكل قسم، وباقي صفحاته تبويبات
  const pages = groups.flatMap(([, items]) => items.map(([href, label, icon]) => ({ href, label: t(label), icon })))
  const taken = new Set(FAMILIES.flatMap((f) => f.paths))
  const single = (href: string, id: string): NavEntry[] => pages.filter((p) => p.href === href).map((p) => ({ id, label: p.label, icon: p.icon, pages: [p] }))
  const family = (id: string): NavEntry[] => {
    const f = FAMILIES.find((x) => x.id === id)!
    const own = f.paths.map((h) => pages.find((p) => p.href === h)).filter((p) => !!p)
    if (!own.length) return []
    return [{ id, label: own.length > 1 ? t(f.label) : own[0].label, icon: own.length > 1 ? f.icon : own[0].icon, pages: own }]
  }
  const nav: NavEntry[] = [
    ...single('/dashboard', 'home'),
    ...single('/approvals', 'approve').map((e) => ({ ...e, badge: pending ?? 0 })),
    ...single('/calendar', 'calendar'),
    ...family('cars'),
    ...family('sales'),
    ...family('crm'),
    ...single('/parties', 'parties'),
    ...family('money'),
    ...family('accounting'),
    ...family('staff'),
    ...single('/chat', 'chat'),
    ...single('/bulletin', 'bulletin'),
    ...family('system'),
    // أي صفحة جديدة مش متصنفة تفضل ظاهرة
    ...pages.filter((p) => !taken.has(p.href) && !['/dashboard', '/approvals', '/calendar', '/parties', '/chat', '/bulletin'].includes(p.href)).map((p) => ({ id: p.href, label: p.label, icon: p.icon, pages: [p] })),
  ]

  return (
    <AppShell
      tenantName={ctx.tenantName}
      brand={lang === 'en' ? 'Maaradak' : 'معرضك'}
      name={String(me?.full_name || ctx.user.email || '')}
      role={(lang === 'en' ? ctx.roleName?.name_en : ctx.roleName?.name_ar) ?? undefined}
      theme={theme}
      groups={groups}
      nav={nav}
      notice={sub && <SubscriptionNotice {...sub} />}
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
      <Suspense>
        <TopLoader />
      </Suspense>
      {children}
    </AppShell>
  )
}
