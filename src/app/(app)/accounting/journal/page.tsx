import { PrintButton } from '@/components/print-button'
import { ExportButton } from '@/components/export-button'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT, tf, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Money, PageHeader, inputCls, type SP } from '@/components/ui'
import { fmtDate } from '@/lib/format'
import { sourceTypeLabel } from '@/lib/labels'
import { AccTabs, PeriodForm, isDate, today, yearStart } from '../shared'

const PAGE = 30

type Line = {
  debit: number
  credit: number
  memo: string | null
  account: { code: string; name: string } | null
  party: { name: string } | null
  car: { make: string; model: string } | null
}
type Entry = {
  id: string
  entry_no: number
  entry_date: string
  description: string
  source_type: string
  source_id: string | null
  reverses_entry_id: string | null
  journal_lines: Line[]
}

function sourceHref(e: Entry) {
  if (!e.source_id) return null
  if (e.source_type === 'sale') return `/sales/${e.source_id}`
  return null
}

export default async function JournalPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('accounting')) redirect('/dashboard')
  const from = isDate(sp.from) ? sp.from! : yearStart()
  const to = isDate(sp.to) ? sp.to! : today()
  const type = sp.type && sp.type in sourceTypeLabel ? sp.type : ''
  const page = Math.max(1, Number(sp.page) || 1)

  let q = supabase
    .from('journal_entries')
    .select(
      'id, entry_no, entry_date, description, source_type, source_id, reverses_entry_id, journal_lines!journal_lines_tenant_id_entry_id_fkey(debit, credit, memo, account:accounts!journal_lines_tenant_id_account_id_fkey(code, name), party:parties!journal_lines_tenant_id_party_id_fkey(name), car:cars!journal_lines_tenant_id_car_id_fkey(make, model))',
      { count: 'exact' },
    )
    .eq('tenant_id', tenantId)
    .gte('entry_date', from)
    .lte('entry_date', to)
    .order('entry_no', { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1)
  if (type) q = q.eq('source_type', type)
  const { data, count } = await q
  const entries = (data ?? []) as unknown as Entry[]
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE))
  const link = (p: number) => `/accounting/journal?${new URLSearchParams({ from, to, ...(type ? { type } : {}), page: String(p) })}`

  return (
    <>
      <PageHeader title={t('الحسابات العامة')} subtitle={tf(t, '{0} قيد في الفترة. كل قيد بيتعمل تلقائيًا من المستند بتاعه، والتصحيح بقيد عكسي.', count ?? 0)} actions={<><ExportButton label={t('تصدير إكسيل')} target="#journal-export" /><PrintButton /></>} />
      <AccTabs active="/accounting/journal" />
      <PeriodForm from={from} to={to}>
        <label className="text-sm">
          <span className="mb-1 block text-gray-600">{t('نوع المستند')}</span>
          <select name="type" defaultValue={type} className={inputCls}>
            <option value="">{t('الكل')}</option>
            {Object.entries(tm(t, sourceTypeLabel)).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </PeriodForm>

      <div id="journal-export" className="space-y-4" data-export-prefix-head={JSON.stringify([t('رقم القيد'), t('التاريخ'), t('البيان')])}>
        {entries.map((e) => {
          const lines = [...e.journal_lines].sort((a, b) => Number(b.debit) - Number(a.debit))
          const total = lines.reduce((s, l) => s + Number(l.debit), 0)
          const href = sourceHref(e)
          return (
            <Card
              key={e.id}
              title={
                <span className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs tabular-nums text-gray-600">#{e.entry_no}</span>
                  <span>{e.description}</span>
                </span>
              }
              actions={
                <span className="flex items-center gap-2 text-xs text-gray-500">
                  <Badge tone={e.source_type === 'reversal' ? 'red' : 'blue'}>{tm(t, sourceTypeLabel)[e.source_type] ?? e.source_type}</Badge>
                  {fmtDate(e.entry_date)}
                  {href && (
                    <Link href={href} className="text-brand-700 hover:underline">
                      {t('المستند')}
                    </Link>
                  )}
                </span>
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full text-sm" data-export-prefix={JSON.stringify([String(e.entry_no), e.entry_date, e.description ?? ''])}>
                  <thead>
                    <tr className="border-b border-gray-200 text-gray-500">
                      <th className="px-3 py-2 text-start font-medium">{t('الحساب')}</th>
                      <th className="px-3 py-2 text-start font-medium">{t('البيان')}</th>
                      <th className="w-32 px-3 py-2 text-start font-medium">{t('مدين')}</th>
                      <th className="w-32 px-3 py-2 text-start font-medium">{t('دائن')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {lines.map((l, i) => (
                      <tr key={i}>
                        <td className={`px-3 py-2 ${Number(l.credit) > 0 ? 'ps-10' : ''}`}>
                          <span className="me-2 tabular-nums text-gray-400">{l.account?.code}</span>
                          {t(l.account?.name ?? '')}
                        </td>
                        <td className="px-3 py-2 text-gray-500">
                          {[l.party?.name, l.car ? `${l.car.make} ${l.car.model}` : null, l.memo].filter(Boolean).join(' · ')}
                        </td>
                        <td className="px-3 py-2">{Number(l.debit) > 0 && <Money v={l.debit} />}</td>
                        <td className="px-3 py-2">{Number(l.credit) > 0 && <Money v={l.credit} />}</td>
                      </tr>
                    ))}
                    <tr className="bg-gray-50 font-semibold" data-export-skip="">
                      <td className="px-3 py-2" colSpan={2}>
                        {t('الإجمالي')}
                      </td>
                      <td className="px-3 py-2">
                        <Money v={total} />
                      </td>
                      <td className="px-3 py-2">
                        <Money v={total} />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Card>
          )
        })}
        {!entries.length && <Card><p className="py-6 text-center text-sm text-gray-500">{t('مفيش قيود في الفترة دي')}</p></Card>}
      </div>

      {pages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-2 text-sm">
          {page > 1 && (
            <Link href={link(page - 1)} className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 hover:bg-gray-50">
              {t('اللي قبله')}
            </Link>
          )}
          <span className="text-gray-500">{tf(t, 'صفحة {0} من {1}', page, pages)}</span>
          {page < pages && (
            <Link href={link(page + 1)} className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 hover:bg-gray-50">
              {t('اللي بعده')}
            </Link>
          )}
        </div>
      )}
    </>
  )
}
