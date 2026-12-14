import { PrintButton } from '@/components/print-button'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT, tf, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Field, Money, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { fmtDate } from '@/lib/format'
import { accountTypeLabel, debitNature, sourceTypeLabel } from '@/lib/labels'
import { AccTabs, PeriodForm, isDate, today, yearStart } from '../shared'

type Acc = { id: string; code: string; name: string; type: string }
type L = {
  debit: number
  credit: number
  memo: string | null
  party: { name: string } | null
  entry: { entry_no: number; entry_date: string; description: string; source_type: string }
}

export default async function LedgerPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('accounting')) redirect('/dashboard')
  const from = isDate(sp.from) ? sp.from! : yearStart()
  const to = isDate(sp.to) ? sp.to! : today()

  const { data: accs } = await supabase.from('accounts').select('id, code, name, type').eq('tenant_id', tenantId).order('code')
  const accounts = (accs ?? []) as Acc[]
  const acc = accounts.find((a) => a.id === sp.account) ?? accounts.find((a) => a.code === sp.code) ?? accounts[0]

  let opening = 0
  let lines: L[] = []
  if (acc) {
    const [{ data: before }, { data: rows }] = await Promise.all([
      supabase
        .from('journal_lines')
        .select('debit, credit, entry:journal_entries!journal_lines_tenant_id_entry_id_fkey!inner(entry_date)')
        .eq('tenant_id', tenantId)
        .eq('account_id', acc.id)
        .lt('entry.entry_date', from),
      supabase
        .from('journal_lines')
        .select(
          'debit, credit, memo, party:parties!journal_lines_tenant_id_party_id_fkey(name), entry:journal_entries!journal_lines_tenant_id_entry_id_fkey!inner(entry_no, entry_date, description, source_type)',
        )
        .eq('tenant_id', tenantId)
        .eq('account_id', acc.id)
        .gte('entry.entry_date', from)
        .lte('entry.entry_date', to),
    ])
    const sign = debitNature(acc.type) ? 1 : -1
    opening = ((before ?? []) as { debit: number; credit: number }[]).reduce((s, r) => s + sign * (Number(r.debit) - Number(r.credit)), 0)
    lines = ((rows ?? []) as unknown as L[]).sort(
      (a, b) => a.entry.entry_date.localeCompare(b.entry.entry_date) || a.entry.entry_no - b.entry.entry_no,
    )
  }
  const sign = acc && debitNature(acc.type) ? 1 : -1
  let run = opening
  const totalD = lines.reduce((s, l) => s + Number(l.debit), 0)
  const totalC = lines.reduce((s, l) => s + Number(l.credit), 0)
  const closing = opening + sign * (totalD - totalC)

  return (
    <>
      <PageHeader
        title={t('الحسابات العامة')}
        subtitle={acc ? tf(t, 'دفتر أستاذ حساب {0} من {1} لحد {2}', `${acc.code} ${t(acc.name)}`, fmtDate(from), fmtDate(to)) : undefined}
        actions={<PrintButton />}
      />
      <AccTabs active="/accounting/ledger" />
      <PeriodForm from={from} to={to}>
        <Field label={t('الحساب')}>
          <select name="account" defaultValue={acc?.id} className={`${inputCls} min-w-64`}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} · {t(a.name)}
              </option>
            ))}
          </select>
        </Field>
      </PeriodForm>

      {acc && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label={t('رصيد أول المدة')} value={<Money v={opening} />} hint={tm(t, accountTypeLabel)[acc.type]} />
            <Stat label={t('إجمالي المدين')} value={<Money v={totalD} />} />
            <Stat label={t('إجمالي الدائن')} value={<Money v={totalC} />} />
            <Stat label={t('رصيد آخر المدة')} value={<Money v={closing} />} />
          </div>
          <Card>
            <Table head={[t('التاريخ'), t('رقم القيد'), t('البيان'), t('النوع'), t('مدين'), t('دائن'), t('الرصيد')]}>
              <tr className="bg-gray-50 font-semibold">
                <Td>{fmtDate(from)}</Td>
                <Td />
                <Td>{t('رصيد أول المدة')}</Td>
                <Td />
                <Td />
                <Td />
                <Td>
                  <Money v={opening} />
                </Td>
              </tr>
              {lines.map((l, i) => {
                run += sign * (Number(l.debit) - Number(l.credit))
                return (
                  <tr key={i}>
                    <Td>{fmtDate(l.entry.entry_date)}</Td>
                    <Td>
                      <Link href={`/accounting/journal?from=${l.entry.entry_date}&to=${l.entry.entry_date}`} className="tabular-nums text-brand-700 hover:underline">
                        #{l.entry.entry_no}
                      </Link>
                    </Td>
                    <Td className="max-w-md whitespace-normal">
                      {l.entry.description}
                      {(l.party?.name || l.memo) && <span className="text-gray-500"> · {[l.party?.name, l.memo].filter(Boolean).join(' · ')}</span>}
                    </Td>
                    <Td className="text-gray-500">{tm(t, sourceTypeLabel)[l.entry.source_type] ?? l.entry.source_type}</Td>
                    <Td>{Number(l.debit) > 0 && <Money v={l.debit} />}</Td>
                    <Td>{Number(l.credit) > 0 && <Money v={l.credit} />}</Td>
                    <Td className="font-semibold">
                      <Money v={run} />
                    </Td>
                  </tr>
                )
              })}
              <tr className="bg-gray-50 font-bold">
                <Td />
                <Td />
                <Td>{t('الإجمالي')}</Td>
                <Td />
                <Td>
                  <Money v={totalD} />
                </Td>
                <Td>
                  <Money v={totalC} />
                </Td>
                <Td>
                  <Money v={closing} />
                </Td>
              </tr>
            </Table>
          </Card>
        </>
      )}
    </>
  )
}
