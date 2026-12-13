import Link from 'next/link'
import { can, getContext } from '@/lib/context'
import { Card, Money, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { ownershipLabel, saleTypeLabel } from '@/lib/labels'
import { fmtDate, fmtMoney, today } from '@/lib/format'

type Totals = { code: string; name: string; type: string; system_key: string | null; debit: number; credit: number }

export default async function ReportsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  const { supabase, tenantId, role } = await getContext()
  const from = sp.from ?? `${today().slice(0, 7)}-01`
  const to = sp.to ?? today()

  const [{ data: sales }, { data: balances }, totalsRes] = await Promise.all([
    supabase
      .from('sales')
      .select('id, sale_date, sale_type, sale_price, car:cars!sales_tenant_id_car_id_fkey(id, make, model, model_year, ownership), customer:parties!sales_tenant_id_customer_party_id_fkey(name)')
      .eq('tenant_id', tenantId)
      .eq('status', 'posted')
      .gte('sale_date', from)
      .lte('sale_date', to)
      .order('sale_date'),
    supabase.from('party_balances').select('*').eq('tenant_id', tenantId).neq('net_balance', 0).order('net_balance'),
    can.post(role)
      ? supabase.rpc('account_totals', { p_tenant: tenantId, p_from: from, p_to: to })
      : Promise.resolve({ data: null }),
  ])

  const carIds = (sales ?? []).map((s) => (s.car as unknown as { id: string }).id)
  const { data: prof } = carIds.length
    ? await supabase.from('car_profitability').select('car_id, revenue, costs, profit').in('car_id', carIds)
    : { data: [] }
  const profit = new Map((prof ?? []).map((p) => [p.car_id, p]))
  const totalProfit = (prof ?? []).reduce((a, p) => a + Number(p.profit), 0)

  const totals = (totalsRes.data ?? []) as Totals[]
  const revenue = totals.filter((t) => t.type === 'revenue')
  const expense = totals.filter((t) => t.type === 'expense')
  const revSum = revenue.reduce((a, t) => a + Number(t.credit) - Number(t.debit), 0)
  const expSum = expense.reduce((a, t) => a + Number(t.debit) - Number(t.credit), 0)

  const debtors = (balances ?? []).filter((b) => Number(b.net_balance) > 0).reverse()
  const creditors = (balances ?? []).filter((b) => Number(b.net_balance) < 0)

  return (
    <>
      <PageHeader title="التقارير" subtitle={`من ${fmtDate(from)} إلى ${fmtDate(to)}`} />
      <form className="mb-6 flex flex-wrap items-end gap-2">
        <input type="date" name="from" defaultValue={from} className={`${inputCls} max-w-[10rem]`} />
        <input type="date" name="to" defaultValue={to} className={`${inputCls} max-w-[10rem]`} />
        <button className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm">عرض</button>
      </form>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="عربيات اتباعت" value={sales?.length ?? 0} />
        <Stat label="ربح العربيات المباعة" value={fmtMoney(totalProfit)} />
        {can.post(role) && <Stat label="صافي الربح في الفترة" value={fmtMoney(revSum - expSum)} hint="الإيرادات ناقص كل المصروفات" />}
      </div>

      {can.post(role) && (
        <Card title="قائمة الدخل" className="mb-6">
          <Table head={['الحساب', 'المبلغ']} empty={!totals.length}>
            {revenue.map((t) => (
              <tr key={t.code}>
                <Td>{t.name}</Td>
                <Td>
                  <Money v={Number(t.credit) - Number(t.debit)} />
                </Td>
              </tr>
            ))}
            <tr className="bg-gray-50 font-semibold">
              <Td>إجمالي الإيرادات</Td>
              <Td>
                <Money v={revSum} />
              </Td>
            </tr>
            {expense.map((t) => (
              <tr key={t.code}>
                <Td>{t.name}</Td>
                <Td>
                  <Money v={-(Number(t.debit) - Number(t.credit))} />
                </Td>
              </tr>
            ))}
            <tr className="bg-gray-50 font-semibold">
              <Td>صافي الربح</Td>
              <Td>
                <Money v={revSum - expSum} />
              </Td>
            </tr>
          </Table>
        </Card>
      )}

      <Card title="ربحية العربيات المباعة" className="mb-6">
        <Table head={['التاريخ', 'العربية', 'الملكية', 'العميل', 'النوع', 'سعر البيع', 'الإيرادات', 'التكاليف', 'الربح']} empty={!sales?.length}>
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
                <Td>{ownershipLabel[car.ownership]}</Td>
                <Td>{(s.customer as unknown as { name: string }).name}</Td>
                <Td>{saleTypeLabel[s.sale_type]}</Td>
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
        <Card title="مديونيات لينا">
          <Table head={['الطرف', 'المبلغ']} empty={!debtors.length}>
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
        <Card title="مديونيات علينا">
          <Table head={['الطرف', 'المبلغ']} empty={!creditors.length}>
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
