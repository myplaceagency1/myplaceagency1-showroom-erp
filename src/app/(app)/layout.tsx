import { LESSONS } from '@/lib/training'
import { getLang, getT } from '@/lib/i18n'
import { Suspense } from 'react'
import { cookies } from 'next/headers'
import { TopLoader } from '@/components/top-loader'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { AppShell, type ShellGroup } from '@/components/app-shell'
import { buildNav } from '@/lib/nav-families'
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
      ['/purchases', 'مشتريات السيارات', 'cash', (c) => c.allow('purchases')],
      ['/prep', 'الفحص والتجهيز', 'check', (c) => c.allow('cars')],
      ['/transfers', 'النقل بين الفروع', 'swap', (c) => c.allow('cars')],
      ['/imports', 'استيراد حسب الطلب', 'globe', (c) => c.allow('cars')],
    ],
  ],
  [
    'المبيعات',
    [
      ['/sales', 'فواتير المبيعات', 'invoice', (c) => c.allow('sales')],
      ['/installments', 'أقساط العملاء', 'clock', (c) => c.allow('sales') || c.allow('payments')],
      ['/deliveries', 'تسليم العربيات', 'car', (c) => c.allow('sales')],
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
      ['/suppliers', 'المعارض والموردين', 'contacts', (c) => c.allow('parties')],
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
      ['/tasks', 'المهام', 'check', () => true],
      ['/attendance', 'الحضور والانصراف', 'clock', () => true],
      ['/leave', 'الإجازات', 'inbox', () => true],
      ['/chat', 'دردشة الفريق', 'chat', () => true],
      ['/training', 'تدريب على السيستم', 'book', () => true],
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

  const pages = groups.flatMap(([, items]) => items.map(([href, label, icon]) => ({ href, label: t(label), icon })))
  const nav = buildNav(pages, { approve: pending ?? 0 }).map((g) => ({
    ...g,
    label: t(g.label),
    entries: g.entries.map((e) => ({ ...e, label: t(e.label) })),
  }))

  return (
    <AppShell
      tenantName={ctx.tenantName}
      brand={lang === 'en' ? 'Maaradak' : 'معرضك'}
      name={String(me?.full_name || ctx.user.email || '')}
      role={(lang === 'en' ? ctx.roleName?.name_en : ctx.roleName?.name_ar) ?? undefined}
      theme={theme}
      groups={groups}
      nav={nav}
      lessons={LESSONS.filter((l) => !l.need || ctx.allow(...l.need)).map((l) => l.id)}
      notice={sub && <SubscriptionNotice {...sub} />}
      logout={logout}
      tenantSwitcher={
        ctx.memberships.length > 1 && (
          <form action={switchTenant} className="mb-4 flex gap-2 px-1">
            <select name="tid" defaultValue={ctx.tenantId} className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm lg:border-white/10 lg:!bg-white/5 lg:!text-slate-200">
              {ctx.memberships.map((m) => (
                <option key={m.tenant_id} value={m.tenant_id} className="text-gray-900">
                  {m.tenants?.name}
                </option>
              ))}
            </select>
            <button className="rounded-lg border border-gray-300 px-3 text-sm lg:border-white/10 lg:text-slate-300 lg:hover:bg-white/5">{t('تبديل')}</button>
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
