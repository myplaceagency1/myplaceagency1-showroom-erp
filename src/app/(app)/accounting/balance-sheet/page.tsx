import { redirect } from 'next/navigation'
import { getT, tf } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Flash, Money, PageHeader, Td, inputCls, type SP } from '@/components/ui'
import { PrintButton } from '@/components/print-button'
import { SubmitButton } from '@/components/submit'
import { fmtDate } from '@/lib/format'
import { AccTabs, isDate, today } from '../shared'
import { closeYear, reopenYear } from '../books-actions'

type Row = { code: string; name: string; type: string; debit: number; credit: number }

export default async function BalanceSheet({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('accounting')) redirect('/dashboard')
  const date = isDate(sp.date) ? sp.date! : today()
  const [{ data }, { data: tenant }] = await Promise.all([
    supabase.rpc('account_totals', { p_tenant: tenantId, p_from: '1900-01-01', p_to: date }),
    supabase.from('tenants').select('books_locked_until').eq('id', tenantId).single(),
  ])
  const rows = ((data ?? []) as Row[]).map((r) => ({ ...r, bal: Number(r.debit) - Number(r.credit) }))
  const side = (type: string, sign: number) => rows.filter((r) => r.type === type && r.bal !== 0).map((r) => ({ code: r.code, name: r.name, v: r.bal * sign }))
  const assets = side('asset', 1)
  const liabilities = side('liability', -1)
  const equity = side('equity', -1)
  // أرباح لسه ما اتقفلتش
  const current = -rows.filter((r) => r.type === 'revenue' || r.type === 'expense').reduce((a, r) => a + r.bal, 0)
  const sum = (x: { v: number }[]) => x.reduce((a, r) => a + r.v, 0)
  const totalAssets = sum(assets)
  const totalRight = sum(liabilities) + sum(equity) + current
  const balanced = Math.abs(totalAssets - totalRight) < 0.01
  const lastYear = Number(today().slice(0, 4)) - 1

  const block = (title: string, list: { code: string; name: string; v: number }[], extra?: [string, number]) => (
    <Card title={t(title)}>
      <table className="w-full text-sm">
        <tbody className="divide-y divide-gray-100">
          {list.map((r) => (
            <tr key={r.code}>
              <Td>{t(r.name)}</Td>
              <Td className="text-end"><Money v={r.v} /></Td>
            </tr>
          ))}
          {extra && (
            <tr>
              <Td>{t(extra[0])}</Td>
              <Td className="text-end"><Money v={extra[1]} /></Td>
            </tr>
          )}
          <tr className="bg-gray-50 font-bold">
            <Td>{t('الإجمالي')}</Td>
            <Td className="text-end"><Money v={sum(list) + (extra?.[1] ?? 0)} /></Td>
          </tr>
        </tbody>
      </table>
    </Card>
  )

  return (
    <>
      <PageHeader title={t('الميزانية العمومية')} subtitle={tf(t, 'المركز المالي في {0}', fmtDate(date))} actions={<PrintButton />} />
      <AccTabs active="/accounting/balance-sheet" />
      <Flash sp={sp} />
      <form className="mb-6 flex flex-wrap items-end gap-2 print:hidden">
        <input type="date" name="date" defaultValue={date} aria-label={t('التاريخ')} className={`${inputCls} max-w-[10rem]`} />
        <button className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm">{t('عرض')}</button>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${balanced ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
          {t(balanced ? 'الميزانية متزنة' : 'الميزانية مش متزنة')}
        </span>
      </form>
      <div className="grid gap-6 lg:grid-cols-2">
        {block('الأصول', assets)}
        <div className="space-y-6">
          {block('الالتزامات', liabilities)}
          {block('حقوق الملكية', equity, ['أرباح الفترة غير المقفولة', current])}
        </div>
      </div>
      {allow('accounting', 'post') && (
        <Card title={t('إقفال السنة')} className="mt-6 print:hidden">
          <p className="mb-4 text-sm text-gray-600">
            {t('الإقفال بيرحّل صافي الربح للأرباح المرحلة ويمنع أي قيد بتاريخ قبل آخر السنة.')}{' '}
            {tenant?.books_locked_until && tf(t, 'الحسابات مقفولة لحد {0}.', fmtDate(tenant.books_locked_until))}
          </p>
          <div className="flex flex-wrap gap-3">
            <form action={closeYear} className="flex gap-2">
              <input name="year" type="number" defaultValue={lastYear} max={lastYear} aria-label={t('السنة')} className={`${inputCls} max-w-[7rem]`} />
              <SubmitButton confirm={t('تقفل السنة دي؟')}>{t('إقفال')}</SubmitButton>
            </form>
            {tenant?.books_locked_until && (
              <form action={reopenYear}>
                <SubmitButton variant="danger" confirm={t('تفتح آخر سنة مقفولة؟')}>{t('فتح آخر سنة')}</SubmitButton>
              </form>
            )}
          </div>
        </Card>
      )}
    </>
  )
}
