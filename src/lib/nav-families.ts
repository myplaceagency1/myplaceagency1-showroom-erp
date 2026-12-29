/** تقسيمة القايمة: نفس فكرة سيستم الوكالة. مجموعات، وجواها أقسام، وصفحات القسم الواحد تبويبات فوق. */
export const NAV_GROUPS: { id: string; label: string }[] = [
  { id: 'work', label: 'شغلي' },
  { id: 'stock', label: 'السيارات' },
  { id: 'sales', label: 'المبيعات' },
  { id: 'clients', label: 'العملاء' },
  { id: 'partners', label: 'المعارض والموردين' },
  { id: 'finance', label: 'الحسابات' },
  { id: 'team', label: 'الفريق' },
  { id: 'admin', label: 'الإدارة' },
]

export const FAMILIES: { id: string; group: string; label: string; icon: string; paths: string[] }[] = [
  { id: 'home', group: 'work', label: 'لوحة التحكم', icon: 'home', paths: ['/dashboard'] },
  { id: 'tasks', group: 'work', label: 'المهام', icon: 'check', paths: ['/tasks'] },
  { id: 'chat', group: 'work', label: 'دردشة الفريق', icon: 'chat', paths: ['/chat'] },
  { id: 'calendar', group: 'work', label: 'التقويم والمواعيد', icon: 'calendar', paths: ['/calendar'] },
  { id: 'training', group: 'work', label: 'تدريب على السيستم', icon: 'book', paths: ['/training'] },
  { id: 'cars', group: 'stock', label: 'المخزون', icon: 'car', paths: ['/cars', '/cars/consignment'] },
  { id: 'purchases', group: 'stock', label: 'مشتريات السيارات', icon: 'cash', paths: ['/purchases'] },
  { id: 'prep', group: 'stock', label: 'الفحص والتجهيز', icon: 'check', paths: ['/prep'] },
  { id: 'transfers', group: 'stock', label: 'النقل بين الفروع', icon: 'swap', paths: ['/transfers'] },
  { id: 'imports', group: 'stock', label: 'استيراد حسب الطلب', icon: 'globe', paths: ['/imports'] },
  { id: 'bulletin', group: 'stock', label: 'نشرة السوق والأسعار', icon: 'tag', paths: ['/bulletin'] },
  { id: 'sales', group: 'sales', label: 'المبيعات', icon: 'invoice', paths: ['/sales', '/calculator'] },
  { id: 'installments', group: 'sales', label: 'أقساط العملاء', icon: 'clock', paths: ['/installments'] },
  { id: 'deliveries', group: 'sales', label: 'تسليم العربيات', icon: 'car', paths: ['/deliveries'] },
  { id: 'crm', group: 'clients', label: 'العملاء المحتملين', icon: 'lead', paths: ['/crm', '/crm/followups', '/crm/activity', '/crm/targets'] },
  { id: 'parties', group: 'clients', label: 'حسابات العملاء والموردين', icon: 'contacts', paths: ['/parties'] },
  { id: 'suppliers', group: 'partners', label: 'المعارض والموردين', icon: 'contacts', paths: ['/suppliers'] },
  { id: 'settlements', group: 'partners', label: 'المقاصات', icon: 'swap', paths: ['/settlements'] },
  { id: 'approve', group: 'finance', label: 'اعتماد المستندات', icon: 'approve', paths: ['/approvals'] },
  { id: 'money', group: 'finance', label: 'الخزينة والبنوك', icon: 'bank', paths: ['/payments', '/cash-boxes', '/cheques', '/finance'] },
  { id: 'accounting', group: 'finance', label: 'الدفاتر المحاسبية', icon: 'journal', paths: ['/accounting/accounts', '/accounting/journal', '/accounting/ledger', '/accounting/assets', '/accounting/reconcile', '/accounting/import'] },
  { id: 'reports', group: 'finance', label: 'التقارير المالية', icon: 'chart', paths: ['/reports', '/accounting/trial-balance', '/accounting/balance-sheet', '/accounting/expenses'] },
  { id: 'attendance', group: 'team', label: 'الحضور والانصراف', icon: 'clock', paths: ['/attendance'] },
  { id: 'leave', group: 'team', label: 'الإجازات', icon: 'inbox', paths: ['/leave'] },
  { id: 'payroll', group: 'team', label: 'الرواتب والعمولات', icon: 'wallet', paths: ['/payroll'] },
  { id: 'users', group: 'admin', label: 'الموظفين والصلاحيات', icon: 'team', paths: ['/users'] },
  { id: 'system', group: 'admin', label: 'الإعدادات', icon: 'settings', paths: ['/settings', '/audit'] },
]

export type NavPage = { href: string; label: string; icon: string }
export type NavEntry = { id: string; label: string; icon: string; pages: NavPage[]; badge?: number }
export type NavGroup = { id: string; label: string; entries: NavEntry[] }

/** بيركّب القايمة من الصفحات اللي المستخدم مسموح له بيها. أي صفحة مش متصنفة بتظهر في آخر مجموعة. */
export function buildNav(pages: NavPage[], badges: Record<string, number> = {}): NavGroup[] {
  const taken = new Set(FAMILIES.flatMap((f) => f.paths))
  const entries = FAMILIES.map((f) => {
    const own = f.paths.map((h) => pages.find((p) => p.href === h)).filter((p): p is NavPage => !!p)
    return { group: f.group, entry: { id: f.id, label: own.length > 1 ? f.label : (own[0]?.label ?? ''), icon: f.icon, pages: own, badge: badges[f.id] } }
  }).filter((x) => x.entry.pages.length)
  const rest = pages.filter((p) => !taken.has(p.href)).map((p) => ({ group: 'admin', entry: { id: p.href, label: p.label, icon: p.icon, pages: [p] } as NavEntry }))
  return NAV_GROUPS.map((g) => ({ ...g, entries: [...entries, ...rest].filter((x) => x.group === g.id).map((x) => x.entry) })).filter((g) => g.entries.length)
}

/** أطول مسار مطابق، علشان /cars/consignment ما يتحسبش على /cars */
export function matchPath(path: string, hrefs: string[]): string | undefined {
  return hrefs.filter((h) => path === h || path.startsWith(h + '/')).sort((a, b) => b.length - a.length)[0]
}
