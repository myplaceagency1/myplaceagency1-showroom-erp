import Link from 'next/link'
import { getT } from '@/lib/i18n'
import { inputCls } from '@/components/ui'

export const ACC_TABS: [string, string][] = [
  ['/accounting/accounts', 'دليل الحسابات'],
  ['/accounting/journal', 'القيود اليومية'],
  ['/accounting/ledger', 'دفتر الأستاذ'],
  ['/accounting/trial-balance', 'ميزان المراجعة'],
  ['/accounting/expenses', 'تحليل المصروفات'],
  ['/accounting/balance-sheet', 'الميزانية العمومية'],
  ['/accounting/assets', 'الأصول الثابتة'],
  ['/accounting/reconcile', 'تسوية البنك'],
  ['/accounting/import', 'قيد يدوي ورفع من إكسيل'],
  ['/reports', 'القوائم المالية'],
]

export async function AccTabs({ active }: { active: string }) {
  const t = await getT()
  return (
    <div className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1 text-sm print:hidden">
      {ACC_TABS.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          className={`whitespace-nowrap rounded-lg px-4 py-2 font-medium ${
            active === href ? 'bg-brand-600 text-white' : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          {t(label)}
        </Link>
      ))}
    </div>
  )
}

export function yearStart() {
  return new Date().getFullYear() + '-01-01'
}
export function today() {
  return new Date().toISOString().slice(0, 10)
}
export const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)

export async function PeriodForm({ from, to, children }: { from: string; to: string; children?: React.ReactNode }) {
  const t = await getT()
  return (
    <form className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4 print:hidden">
      {children}
      <label className="text-sm">
        <span className="mb-1 block text-gray-600">{t('من')}</span>
        <input type="date" name="from" defaultValue={from} className={inputCls} />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-gray-600">{t('لحد')}</span>
        <input type="date" name="to" defaultValue={to} className={inputCls} />
      </label>
      <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">{t('عرض')}</button>
    </form>
  )
}
