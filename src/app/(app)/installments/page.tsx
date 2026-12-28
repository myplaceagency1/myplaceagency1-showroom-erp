import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT, tf } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, Money, PageHeader, Stat, Table, Td, type SP } from '@/components/ui'
import { PrintButton } from '@/components/print-button'
import { rowState, type InstallmentRow } from '@/lib/installments'
import { fmtDate } from '@/lib/format'
import { addDays, todayLocal } from '@/lib/tz'

const TABS = { due: 'المستحق والمتأخر', late: 'المتأخر', open: 'كل اللي لسه', paid: 'المدفوع' } as const
type Tab = keyof typeof TABS

export default async function InstallmentsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('sales') && !allow('payments')) redirect('/dashboard')
  // الصفحة الواحدة من قاعدة البيانات آخرها 1000 صف
  const all: InstallmentRow[] = []
  let failed = false
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.rpc('installment_rows', { p_tenant: tenantId }).range(from, from + 999)
    if (error) failed = true
    all.push(...((data ?? []) as InstallmentRow[]))
    if (error || (data ?? []).length < 1000) break
  }
  const today = todayLocal()
  const week = addDays(today, 7)
  const tab: Tab = sp.tab && sp.tab in TABS ? (sp.tab as Tab) : 'due'
  const open = all.filter((r) => Number(r.remaining) > 0)
  const late = open.filter((r) => r.due_date < today)
  const sum = (a: InstallmentRow[]) => a.reduce((s, r) => s + Number(r.remaining), 0)
  const rows = tab === 'late' ? late : tab === 'open' ? open : tab === 'paid' ? all.filter((r) => Number(r.remaining) <= 0).reverse() : open.filter((r) => r.due_date <= week)
  const people = new Map<string, { name: string; phone: string | null; left: number; late: number; next: string }>()
  for (const r of open) {
    const p = people.get(r.customer_id) ?? { name: r.customer_name, phone: r.customer_phone, left: 0, late: 0, next: r.due_date }
    p.left += Number(r.remaining)
    if (r.due_date < today) p.late += Number(r.remaining)
    people.set(r.customer_id, p)
  }

  return (
    <>
      <PageHeader title={t('أقساط العملاء')} subtitle={t('العربيات اللي المعرض مقسّطها بنفسه: المستحق والمتأخر والمتبقي على كل عميل')} actions={<><PrintButton />{allow('sales', 'create') && <LinkButton href="/sales/new?type=installment">{t('بيع بالتقسيط')}</LinkButton>}</>} />
      <Flash sp={failed ? { error: 'الأقساط ما اتحملتش، حدّث الصفحة' } : sp} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label={t('متأخر')} value={<Money v={sum(late)} />} hint={tf(t, '{0} قسط', late.length)} href="/installments?tab=late" />
        <Stat label={t('مستحق النهارده')} value={<Money v={sum(open.filter((r) => r.due_date === today))} />} />
        <Stat label={t('خلال 7 أيام')} value={<Money v={sum(open.filter((r) => r.due_date > today && r.due_date <= week))} />} />
        <Stat label={t('إجمالي المتبقي')} value={<Money v={sum(open)} />} href="/installments?tab=open" />
      </div>
      <nav className="mb-4 flex flex-wrap gap-2 text-sm print:hidden">
        {(Object.keys(TABS) as Tab[]).map((k) => (
          <Link key={k} href={`/installments?tab=${k}`} aria-current={tab === k ? 'page' : undefined} className={`rounded-lg px-4 py-2 font-medium ${tab === k ? 'bg-brand-600 text-white' : 'border border-gray-300 bg-white text-gray-600'}`}>
            {t(TABS[k])}
          </Link>
        ))}
      </nav>
      <Table head={[t('الاستحقاق'), t('العميل'), t('العربية'), t('القسط'), t('المبلغ'), t('المدفوع'), t('المتبقي'), t('الحالة'), '']} empty={!rows.length} emptyText="مفيش أقساط هنا">
        {rows.map((r) => {
          const st = rowState(r, today)
          return (
            <tr key={r.installment_id}>
              <Td>{fmtDate(r.due_date)}</Td>
              <Td>
                <Link href={`/parties/${r.customer_id}`} className="font-medium text-brand-700">{r.customer_name}</Link>
                {r.customer_phone && <div className="text-xs text-gray-500"><a href={`tel:${r.customer_phone}`} dir="ltr">{r.customer_phone}</a></div>}
              </Td>
              <Td><Link href={`/sales/${r.sale_id}`} className="hover:underline">{r.car}</Link></Td>
              <Td>{r.seq === 0 ? t('المقدم') : r.seq}</Td>
              <Td><Money v={r.amount} /></Td>
              <Td><Money v={r.paid} /></Td>
              <Td className="font-semibold"><Money v={r.remaining} /></Td>
              <Td><Badge tone={st.tone}>{t(st.label)}</Badge></Td>
              <Td>
                {Number(r.remaining) > 0 && allow('payments', 'create') && (
                  <Link href={`/payments/new?direction=in&party=${r.customer_id}&sale=${r.sale_id}&amount=${r.remaining}`} className="text-sm font-semibold text-brand-700 print:hidden">{t('تحصيل')}</Link>
                )}
              </Td>
            </tr>
          )
        })}
      </Table>
      {people.size > 0 && (
        <Card title={t('المتبقي على كل عميل')} className="mt-6">
          <Table head={[t('العميل'), t('أقرب ميعاد'), t('متأخر'), t('المتبقي')]}>
            {[...people].sort((a, b) => b[1].late - a[1].late || b[1].left - a[1].left).map(([id, p]) => (
              <tr key={id}>
                <Td><Link href={`/parties/${id}`} className="font-medium text-brand-700">{p.name}</Link></Td>
                <Td>{fmtDate(p.next)}</Td>
                <Td className={p.late > 0 ? 'font-semibold text-red-700' : ''}>{p.late > 0 ? <Money v={p.late} /> : '—'}</Td>
                <Td className="font-semibold"><Money v={p.left} /></Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  )
}
