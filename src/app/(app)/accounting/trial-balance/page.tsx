import { PrintButton } from '@/components/print-button'
import { ExportButton } from '@/components/export-button'
import { redirect } from 'next/navigation'
import { getT, tf, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Money, PageHeader, Td, type SP } from '@/components/ui'
import { fmtDate } from '@/lib/format'
import { accountTypeLabel } from '@/lib/labels'
import { AccTabs, PeriodForm, isDate, today, yearStart } from '../shared'

type Row = { code: string; name: string; type: string; debit: number; credit: number }

export default async function TrialBalance({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('accounting')) redirect('/dashboard')
  const from = isDate(sp.from) ? sp.from! : yearStart()
  const to = isDate(sp.to) ? sp.to! : today()
  const dayBefore = new Date(new Date(from).getTime() - 86400000).toISOString().slice(0, 10)

  const [{ data: open }, { data: move }] = await Promise.all([
    supabase.rpc('account_totals', { p_tenant: tenantId, p_from: '1900-01-01', p_to: dayBefore }),
    supabase.rpc('account_totals', { p_tenant: tenantId, p_from: from, p_to: to }),
  ])
  const map = new Map<string, { code: string; name: string; type: string; od: number; oc: number; md: number; mc: number }>()
  for (const r of (open ?? []) as Row[]) {
    const d = Number(r.debit ?? 0) - Number(r.credit ?? 0)
    map.set(r.code, { code: r.code, name: r.name, type: r.type, od: Math.max(d, 0), oc: Math.max(-d, 0), md: 0, mc: 0 })
  }
  for (const r of (move ?? []) as Row[]) {
    const x = map.get(r.code) ?? { code: r.code, name: r.name, type: r.type, od: 0, oc: 0, md: 0, mc: 0 }
    x.md = Number(r.debit ?? 0)
    x.mc = Number(r.credit ?? 0)
    map.set(r.code, x)
  }
  const rows = [...map.values()].sort((a, b) => a.code.localeCompare(b.code))
  const end = (r: (typeof rows)[number]) => r.od - r.oc + r.md - r.mc
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0)
  const tot = {
    od: sum((r) => r.od),
    oc: sum((r) => r.oc),
    md: sum((r) => r.md),
    mc: sum((r) => r.mc),
    ed: sum((r) => Math.max(end(r), 0)),
    ec: sum((r) => Math.max(-end(r), 0)),
  }
  const balanced = Math.abs(tot.ed - tot.ec) < 0.01

  return (
    <>
      <PageHeader title={t('الحسابات العامة')} subtitle={tf(t, 'ميزان المراجعة من {0} لحد {1}', fmtDate(from), fmtDate(to))} actions={<><ExportButton label={t('تصدير إكسيل')} /><PrintButton /></>} />
      <AccTabs active="/accounting/trial-balance" />
      <PeriodForm from={from} to={to} />
      <Card
        title={t('ميزان المراجعة بالأرصدة والمجاميع')}
        actions={
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${balanced ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
            {t(balanced ? 'الميزان متزن' : 'الميزان مش متزن')}
          </span>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500">
                <th rowSpan={2} className="px-3 py-2 text-start font-medium">{t('الكود')}</th>
                <th rowSpan={2} className="px-3 py-2 text-start font-medium">{t('الحساب')}</th>
                <th rowSpan={2} className="px-3 py-2 text-start font-medium">{t('النوع')}</th>
                <th colSpan={2} className="border-s border-gray-200 px-3 py-2 text-center font-medium">{t('رصيد أول المدة')}</th>
                <th colSpan={2} className="border-s border-gray-200 px-3 py-2 text-center font-medium">{t('حركة الفترة')}</th>
                <th colSpan={2} className="border-s border-gray-200 px-3 py-2 text-center font-medium">{t('رصيد آخر المدة')}</th>
              </tr>
              <tr className="border-b border-gray-200 text-xs text-gray-500">
                {[0, 1, 2].map((i) => (
                  <th key={i} colSpan={2} className="border-s border-gray-200 p-0">
                    <div className="grid grid-cols-2">
                      <span className="px-3 py-1.5">{t('مدين')}</span>
                      <span className="px-3 py-1.5">{t('دائن')}</span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((r) => {
                const e = end(r)
                return (
                  <tr key={r.code}>
                    <Td className="tabular-nums text-gray-500">{r.code}</Td>
                    <Td>
                      <a href={`/accounting/ledger?code=${r.code}&from=${from}&to=${to}`} className="hover:text-brand-700 hover:underline">
                        {t(r.name)}
                      </a>
                    </Td>
                    <Td className="text-gray-500">{tm(t, accountTypeLabel)[r.type]}</Td>
                    {[r.od, r.oc, r.md, r.mc, Math.max(e, 0), Math.max(-e, 0)].map((v, i) => (
                      <Td key={i} className={i % 2 === 0 ? 'border-s border-gray-100' : ''}>
                        {v ? <Money v={v} /> : <span className="text-gray-300">—</span>}
                      </Td>
                    ))}
                  </tr>
                )
              })}
              <tr className="bg-gray-50 font-bold">
                <Td />
                <Td>{t('الإجمالي')}</Td>
                <Td />
                {[tot.od, tot.oc, tot.md, tot.mc, tot.ed, tot.ec].map((v, i) => (
                  <Td key={i} className={i % 2 === 0 ? 'border-s border-gray-200' : ''}>
                    <Money v={v} />
                  </Td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
