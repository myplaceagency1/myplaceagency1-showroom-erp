import Link from 'next/link'
import { getT } from '@/lib/i18n'
import { PrintButton } from './print-button'
import { fmtDate } from '@/lib/format'

/** ورقة مطبوعة بترويسة المعرض (عقد، إيصال، عرض سعر) */
export async function DocSheet({ tenant, title, no, date, back, actions, sign, children }: {
  tenant: { name: string; commercial_register: string | null; tax_card: string | null } | null
  title: string
  no: string
  date: string
  back: string
  actions?: React.ReactNode
  sign: string[]
  children: React.ReactNode
}) {
  const t = await getT()
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href={back} className="text-sm text-brand-700">← {t('رجوع')}</Link>
        <div className="flex gap-2">
          {actions}
          <PrintButton label="طباعة" />
        </div>
      </div>
      <div className="rounded-xl border border-gray-300 bg-white p-8 text-gray-900 print:border-0 print:p-0">
        <div className="flex items-start justify-between gap-4 border-b-2 border-gray-800 pb-4">
          <div>
            <h1 className="text-2xl font-extrabold">{tenant?.name}</h1>
            <div className="mt-1 text-xs text-gray-600">
              {tenant?.commercial_register && <div>{t('سجل تجاري')}: {tenant.commercial_register}</div>}
              {tenant?.tax_card && <div>{t('بطاقة ضريبية')}: {tenant.tax_card}</div>}
            </div>
          </div>
          <div className="text-end">
            <div className="text-xl font-bold">{t(title)}</div>
            <div className="mt-1 text-sm">{t('رقم')}: <span dir="ltr">{no}</span></div>
            <div className="text-sm">{t('التاريخ')}: {fmtDate(date)}</div>
          </div>
        </div>
        {children}
        <div className="mt-16 grid gap-10 text-center text-sm" style={{ gridTemplateColumns: `repeat(${sign.length}, 1fr)` }}>
          {sign.map((s) => (
            <div key={s} className="border-t border-gray-500 pt-2">{t(s)}</div>
          ))}
        </div>
      </div>
    </div>
  )
}

export async function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  const t = await getT()
  return (
    <table className="mt-4 w-full border-collapse text-sm">
      <tbody>
        {rows.filter(([, v]) => v || v === 0).map(([k, v]) => (
          <tr key={k}>
            <td className="w-44 border border-gray-300 bg-gray-50 px-3 py-2 font-medium">{t(k)}</td>
            <td className="border border-gray-300 px-3 py-2">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
