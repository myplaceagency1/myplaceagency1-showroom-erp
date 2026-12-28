import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Flash, LinkButton, Money, PageHeader, Stat, Table, Td, type SP } from '@/components/ui'
import { fmtDate } from '@/lib/format'
import { importStatusLabel, importStatusTone } from '@/lib/labels'
import { todayLocal } from '@/lib/tz'
import { importTotals } from './cost'

export default async function ImportsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('cars')) redirect('/dashboard')
  let q = supabase
    .from('import_orders')
    .select('*, customer:parties!import_orders_tenant_id_customer_party_id_fkey(name)')
    .eq('tenant_id', tenantId)
    .order('order_no', { ascending: false })
  const open = sp.s !== 'closed' && sp.s !== 'all'
  if (open) q = q.not('status', 'in', '(delivered,cancelled)')
  if (sp.s === 'closed') q = q.in('status', ['delivered', 'cancelled'])
  const { data } = await q
  const rows = data ?? []
  const today = todayLocal()
  const late = rows.filter((r) => r.expected_arrival && r.expected_arrival < today && !['arrived', 'delivered', 'cancelled'].includes(r.status))

  return (
    <>
      <PageHeader
        title={t('استيراد السيارات حسب الطلب')}
        subtitle={t('كل طلب من اتفاق العميل لحد ما العربية توصل وتتسلم، بالتكلفة والربح المتوقع')}
        actions={allow('cars', 'create') && <LinkButton href="/imports/new">{t('طلب استيراد جديد')}</LinkButton>}
      />
      <Flash sp={sp} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3">
        <Stat icon="car" tone="blue" label={t('طلبات شغالة')} value={rows.filter((r) => !['delivered', 'cancelled'].includes(r.status)).length} />
        <Stat icon="clock" tone="red" label={t('متأخرة عن ميعاد الوصول')} value={late.length} />
        <Stat
          icon="chart"
          tone="green"
          label={t('الربح المتوقع للطلبات دي')}
          value={<Money v={rows.reduce((s, r) => s + (importTotals(r).profit ?? 0), 0)} />}
        />
      </div>
      <div className="mb-4 flex gap-2 text-sm">
        {(
          [
            ['open', 'شغالة'],
            ['closed', 'اتسلمت أو اتلغت'],
            ['all', 'الكل'],
          ] as const
        ).map(([k, l]) => (
          <Link key={k} href={`/imports?s=${k}`} className={`rounded-lg px-4 py-2 font-medium ${(sp.s ?? 'open') === k ? 'bg-brand-600 text-white' : 'border border-gray-300 bg-white text-gray-600'}`}>
            {t(l)}
          </Link>
        ))}
      </div>
      <Table head={[t('رقم'), t('العربية'), t('العميل'), t('الحالة'), t('الوصول المتوقع'), t('التكلفة'), t('سعر البيع'), t('الربح المتوقع')]} empty={!rows.length}>
        {rows.map((r) => {
          const c = importTotals(r)
          return (
            <tr key={r.id}>
              <Td className="tabular-nums">
                <Link href={`/imports/${r.id}`} className="font-semibold text-brand-700 hover:underline">
                  #{r.order_no}
                </Link>
              </Td>
              <Td>
                <Link href={`/imports/${r.id}`} className="hover:underline">
                  {r.make} {r.model} {r.trim ?? ''} {r.model_year ?? ''}
                </Link>
                {r.origin_country && <div className="text-xs text-gray-500">{r.origin_country}</div>}
              </Td>
              <Td>{(r.customer as { name: string } | null)?.name ?? '—'}</Td>
              <Td>
                <Badge tone={importStatusTone[r.status]}>{tm(t, importStatusLabel)[r.status]}</Badge>
              </Td>
              <Td className={late.includes(r) ? 'font-semibold text-red-700' : ''}>{r.expected_arrival ? fmtDate(r.expected_arrival) : '—'}</Td>
              <Td>{c.total ? <Money v={c.total} /> : '—'}</Td>
              <Td>{r.sale_price ? <Money v={r.sale_price} /> : '—'}</Td>
              <Td className={(c.profit ?? 0) < 0 ? 'text-red-700' : 'text-green-700'}>{c.profit != null ? <Money v={c.profit} /> : '—'}</Td>
            </tr>
          )
        })}
      </Table>
    </>
  )
}
