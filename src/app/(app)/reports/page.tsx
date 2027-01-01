import { allRows, inChunks } from '@/lib/all-rows'
import { PrintButton } from '@/components/print-button'
import { getT, tf } from '@/lib/i18n'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { Card, Money, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { ownershipLabel, saleTypeLabel } from '@/lib/labels'
import { fmtDate, fmtMoney, today } from '@/lib/format'

type SaleRow = { id: string; sale_date: string; sale_type: string; sale_price: number; car: unknown; customer: unknown }
type Totals = { code: string; name: string; type: string; system_key: string | null; debit: number; credit: number }

export default async function ReportsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  const from = sp.from ?? `${today().slice(0, 7)}-01`
  const to = sp.to ?? today()

  const [{ data: sales }, { data: balances }, totalsRes] = await Promise.all([
    allRows<SaleRow>(() => supabase
      .from('sales')
      .select('id, sale_date, sale_type, sale_price, car:cars!sales_tenant_id_car_id_fkey(id, make, model, model_year, ownership), customer:parties!sales_tenant_id_customer_party_id_fkey(name)')
      .eq('tenant_id', tenantId)
      .eq('status', 'posted')
      .gte('sale_date', from)
      .lte('sale_date', to)
      .order('sale_date')),
    allRows(() => supabase.from('party_balances').select('*').eq('tenant_id', tenantId).neq('net_balance', 0).order('net_balance'), ['party_id']),
    allow('accounting', 'view')
      ? supabase.rpc('account_totals', { p_tenant: tenantId, p_from: from, p_to: to, p_closing: false })
      : Promise.resolve({ data: null }),
  ])

  const carIds = [...new Set(sales.map((s) => (s.car as { id: string }).id))]
  const prof = await inChunks<{ car_id: string; revenue: number; costs: number; profit: number }>(carIds, (ids) =>
    supabase.from('car_profitability').select('car_id, revenue, costs, profit').in('car_id', ids),
  )
  const profit = new Map((prof ?? []).map((p) => [p.car_id, p]))
  const totalProfit = (prof ?? []).reduce((a, p) => a + Number(p.profit), 0)

  const totals = (totalsRes.data ?? []) as Totals[]
  const revenue = totals.filter((x) => x.type === 'revenue')
  const expense = totals.filter((x) => x.type === 'expense')
  const revSum = revenue.reduce((a, x) => a + Number(x.credit) - Number(x.debit), 0)
  const expSum = expense.reduce((a, x) => a + Number(x.debit) - Number(x.credit), 0)

  const debtors = (balances ?? []).filter((b) => Number(b.net_balance) > 0).reverse()
  const creditors = (balances ?? []).filter((b) => Number(b.net_balance) < 0)

  return (
    <>
      <PageHeader title={t('القوائم المالية والتقارير')} subtitle={tf(t, 'من {0} إلى {1}', fmtDate(from), fmtDate(to))} actions={<PrintButton />} />
      <form className="mb-6 flex flex-wrap items-end gap-2">
        <input type="date" name="from" defaultValue={from} className={`${inputCls} max-w-[10rem]`} />
        <input type="date" name="to" defaultValue={to} className={`${inputCls} max-w-[10rem]`} />
        <button className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm">{t('عرض')}</button>
      </form>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3">
        <Stat label={t('عربيات اتباعت')} value={sales?.length ?? 0} />
        <Stat label={t('ربح العربيات المباعة')} value={fmtMoney(totalProfit)} />
        {allow('accounting', 'view') && <Stat label={t('صافي الربح في الفترة')} value={fmtMoney(revSum - expSum)} hint={t('الإيرادات ناقص كل المصروفات')} />}
      </div>

      {allow('accounting', 'view') && (
        <Card title={t('قائمة الدخل')} className="mb-6">
          <Table head={[t('الحساب'), t('المبلغ')]} empty={!totals.length}>
            {revenue.map((x) => (
              <tr key={x.code}>
                <Td>{t(x.name)}</Td>
                <Td>
                  <Money v={Number(x.credit) - Number(x.debit)} />
                </Td>
              </tr>
            ))}
            <tr className="bg-gray-50 font-semibold">
              <Td>{t('إجمالي الإيرادات')}</Td>
              <Td>
                <Money v={revSum} />
              </Td>
            </tr>
            {expense.map((x) => (
              <tr key={x.code}>
                <Td>{t(x.name)}</Td>
                <Td>
                  <Money v={-(Number(x.debit) - Number(x.credit))} />
                </Td>
              </tr>
            ))}
            <tr className="bg-gray-50 font-semibold">
              <Td>{t('صافي الربح')}</Td>
              <Td>
                <Money v={revSum - expSum} />
              </Td>
            </tr>
          </Table>
        </Card>
      )}

      <Card title={t('ربحية العربيات المباعة')} className="mb-6">
        <Table head={[t('التاريخ'), t('العربية'), t('الملكية'), t('العميل'), t('النوع'), t('سعر البيع'), t('الإيرادات'), t('التكاليف'), t('الربح')]} empty={!sales?.length}>
          {(sales ?? []).map((s) => {
            const car = s.car as unknown as { id: string; make: string; model: string; model_year: number | null; ownership: string }
            const p = profit.get(car.id)
            return (
              <tr key={s.id}>
                <Td>{fmtDate(s.sale_date)}</Td>
                <Td>
                  <Link href={`/cars/${car.id}`} className="text-brand-700">
                    {car.make} {car.model} {car.model_year ?? ''}
                  </Link>
                </Td>
                <Td>{t(ownershipLabel[car.ownership])}</Td>
                <Td>{(s.customer as unknown as { name: string }).name}</Td>
                <Td>{t(saleTypeLabel[s.sale_type])}</Td>
                <Td>
                  <Money v={s.sale_price} />
                </Td>
                <Td>
                  <Money v={p?.revenue} />
                </Td>
                <Td>
                  <Money v={p?.costs} />
                </Td>
                <Td className="font-semibold">
                  <Money v={p?.profit} />
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={t('مديونيات لينا')}>
          <Table head={[t('الطرف'), t('المبلغ')]} empty={!debtors.length}>
            {debtors.map((b) => (
              <tr key={b.party_id}>
                <Td>
                  <Link href={`/parties/${b.party_id}`} className="text-brand-700">
                    {b.name}
                  </Link>
                </Td>
                <Td className="font-semibold">
                  <Money v={b.net_balance} />
                </Td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title={t('مديونيات علينا')}>
          <Table head={[t('الطرف'), t('المبلغ')]} empty={!creditors.length}>
            {creditors.map((b) => (
              <tr key={b.party_id}>
                <Td>
                  <Link href={`/parties/${b.party_id}`} className="text-brand-700">
                    {b.name}
                  </Link>
                </Td>
                <Td className="font-semibold">
                  <Money v={-Number(b.net_balance)} />
                </Td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>
    </>
  )
}
