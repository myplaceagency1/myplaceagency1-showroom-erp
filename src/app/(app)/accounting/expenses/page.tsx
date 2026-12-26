import { redirect } from 'next/navigation'
import { getT, tf } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Money, PageHeader, Stat } from '@/components/ui'
import { PrintButton } from '@/components/print-button'
import { fmtDate } from '@/lib/format'
import { AccTabs, PeriodForm, isDate, today } from '../shared'
import type { SP } from '@/components/ui'

type Row = { code: string; name: string; type: string; debit: number; credit: number }

export default async function ExpensesAnalysis({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('accounting') && !allow('reports')) redirect('/dashboard')
  const from = isDate(sp.from) ? sp.from! : today().slice(0, 8) + '01'
  const to = isDate(sp.to) ? sp.to! : today()
  const { data } = await supabase.rpc('account_totals', { p_tenant: tenantId, p_from: from, p_to: to, p_closing: false })
  const rows = ((data ?? []) as Row[])
    .filter((r) => r.type === 'expense' && !['5100'].includes(r.code))
    .map((r) => ({ ...r, amount: Number(r.debit ?? 0) - Number(r.credit ?? 0) }))
    .filter((r) => r.amount !== 0)
    .sort((a, b) => b.amount - a.amount)
  const total = rows.reduce((s, r) => s + r.amount, 0)
  const max = rows[0]?.amount || 1

  return (
    <>
      <PageHeader title={t('الحسابات العامة')} subtitle={tf(t, 'تحليل المصروفات من {0} لحد {1}', fmtDate(from), fmtDate(to))} actions={<PrintButton />} />
      <AccTabs active="/accounting/expenses" />
      <PeriodForm from={from} to={to} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat icon="out" tone="red" label={t('إجمالي المصروفات')} value={<Money v={total} />} hint={t('من غير تكلفة العربيات المباعة')} />
        <Stat icon="chart" tone="amber" label={t('أكبر بند')} value={rows[0] ? t(rows[0].name) : '—'} hint={rows[0] ? `${Math.round((rows[0].amount / (total || 1)) * 100)}%` : undefined} />
        <Stat icon="journal" tone="gray" label={t('عدد البنود')} value={rows.length} />
      </div>
      <Card title={t('المصروفات حسب النوع')}>
        <div className="space-y-3">
          {rows.map((r) => (
            <a key={r.code} href={`/accounting/ledger?code=${r.code}&from=${from}&to=${to}`} className="block rounded-lg p-2 hover:bg-gray-50">
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span>
                  <span className="me-2 tabular-nums text-gray-400">{r.code}</span>
                  {t(r.name)}
                </span>
                <span className="font-semibold">
                  <Money v={r.amount} /> <span className="text-xs font-normal text-gray-500">({Math.round((r.amount / (total || 1)) * 100)}%)</span>
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-ignite-500" style={{ width: `${Math.max(2, (r.amount / max) * 100)}%` }} />
              </div>
            </a>
          ))}
          {!rows.length && <p className="py-6 text-center text-sm text-gray-500">{t('مفيش مصروفات في الفترة دي')}</p>}
        </div>
        <p className="mt-4 text-xs text-gray-500 print:hidden">{t('تقدر تضيف أنواع مصروفات جديدة من دليل الحسابات (حساب فرعي تحت المصروفات)، وتظهر على طول في سند الصرف.')}</p>
      </Card>
    </>
  )
}
