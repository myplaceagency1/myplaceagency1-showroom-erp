/** الصفحات اللي بتتجمع تحت بند واحد في القايمة وتظهر تبويبات فوق */
export const FAMILIES: { id: string; label: string; icon: string; paths: string[] }[] = [
  { id: 'cars', label: 'السيارات', icon: 'car', paths: ['/cars', '/cars/consignment', '/imports'] },
  { id: 'sales', label: 'المبيعات', icon: 'invoice', paths: ['/sales', '/installments', '/calculator'] },
  { id: 'crm', label: 'العملاء المحتملين', icon: 'lead', paths: ['/crm', '/crm/followups', '/crm/activity', '/crm/targets'] },
  { id: 'money', label: 'الخزينة والبنوك', icon: 'bank', paths: ['/payments', '/cash-boxes', '/cheques', '/finance', '/settlements'] },
  { id: 'accounting', label: 'الحسابات العامة', icon: 'tree', paths: ['/accounting/accounts', '/accounting/journal', '/accounting/ledger', '/accounting/trial-balance', '/accounting/balance-sheet', '/reports', '/accounting/expenses', '/accounting/assets', '/accounting/reconcile', '/accounting/import'] },
  { id: 'staff', label: 'شؤون الموظفين', icon: 'team', paths: ['/users', '/tasks', '/attendance', '/leave', '/payroll'] },
  { id: 'system', label: 'الإعدادات', icon: 'settings', paths: ['/settings', '/audit'] },
]

export type NavPage = { href: string; label: string; icon: string }

/** أطول مسار مطابق، علشان /cars/consignment ما يتحسبش على /cars */
export function matchPath(path: string, hrefs: string[]): string | undefined {
  return hrefs.filter((h) => path === h || path.startsWith(h + '/')).sort((a, b) => b.length - a.length)[0]
}
