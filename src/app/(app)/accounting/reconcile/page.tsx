import { redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { listBoxes } from '@/lib/lookups'
import { Card, Field, Flash, Money, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { fmtDate, fmtMoney } from '@/lib/format'
import { isDate, today } from '../shared'
import { removeMatch, saveMatches } from '../books-actions'

type Line = { id: number; entry_date: string; description: string; debit: number; credit: number }

export default async function Reconcile({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('accounting')) redirect('/dashboard')
  const boxes = await listBoxes(supabase, tenantId)
  const box = boxes.find((b) => b.id === sp.box)?.id ?? boxes[0]?.id
  const date = isDate(sp.date) ? sp.date! : today()
  const balance = sp.balance && Number.isFinite(Number(sp.balance)) ? Number(sp.balance) : null
  const [{ data: lines }, { data: matched }] = box
    ? await Promise.all([
        supabase.rpc('bank_open_lines', { p_tenant: tenantId, p_box: box, p_to: date }),
        supabase.rpc('bank_matched_total', { p_tenant: tenantId, p_box: box }),
      ])
    : [{ data: [] }, { data: 0 }]
  const open = (lines ?? []) as Line[]
  const { data: recent } = box
    ? await supabase
        .from('bank_matches')
        .select('line_id, statement_date, line:journal_lines(debit, credit, entry:journal_entries!journal_lines_tenant_id_entry_id_fkey(entry_date, description))')
        .eq('tenant_id', tenantId)
        .eq('cash_box_id', box)
        .order('matched_at', { ascending: false })
        .limit(50)
    : { data: [] }

  return (
    <>
      <PageHeader title={t('تسوية البنك')} subtitle={t('علّم على الحركات اللي ظاهرة في كشف البنك')} />
      <Flash sp={sp} />
      <form className="mb-6 grid items-end gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-4">
        <Field label={t('الحساب البنكي أو الخزنة')}>
          <select name="box" defaultValue={box} className={inputCls}>
            {boxes.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </Field>
        <Field label={t('تاريخ الكشف')}><input name="date" type="date" defaultValue={date} className={inputCls} /></Field>
        <Field label={t('رصيد الكشف')}><input name="balance" type="number" step="0.01" defaultValue={balance ?? ''} className={inputCls} /></Field>
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white">{t('عرض')}</button>
      </form>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4">
        <Stat label={t('رصيد الحركات المتطابقة')} value={fmtMoney(Number(matched ?? 0))} />
        <Stat label={t('الفرق عن الكشف')} value={balance == null ? '—' : fmtMoney(balance - Number(matched ?? 0))} hint={t('صفر يعني الحساب متطابق')} />
      </div>
      <Card title={t('حركات لسه ما اتطابقتش')}>
        <form action={saveMatches}>
          <input type="hidden" name="box" value={box ?? ''} />
          <input type="hidden" name="date" value={date} />
          <input type="hidden" name="balance" value={balance ?? ''} />
          <Table head={['', t('التاريخ'), t('البيان'), t('داخل'), t('خارج')]} empty={!open.length}>
            {open.map((l) => (
              <tr key={l.id}>
                <Td><input type="checkbox" name="line" value={l.id} aria-label={l.description} className="h-5 w-5" /></Td>
                <Td>{fmtDate(l.entry_date)}</Td>
                <Td>{l.description}</Td>
                <Td>{Number(l.debit) > 0 && <Money v={l.debit} />}</Td>
                <Td>{Number(l.credit) > 0 && <Money v={l.credit} />}</Td>
              </tr>
            ))}
          </Table>
          {allow('accounting', 'edit') && !!open.length && (
            <div className="mt-4"><SubmitButton>{t('حفظ المطابقة')}</SubmitButton></div>
          )}
        </form>
      </Card>
      {!!recent?.length && (
        <Card title={t('آخر الحركات المتطابقة')} className="mt-6">
          <Table head={[t('التاريخ'), t('البيان'), t('المبلغ'), t('تاريخ الكشف'), '']}>
            {recent.map((m) => {
              const l = m.line as unknown as { debit: number; credit: number; entry: { entry_date: string; description: string } }
              return (
                <tr key={m.line_id}>
                  <Td>{fmtDate(l.entry.entry_date)}</Td>
                  <Td>{l.entry.description}</Td>
                  <Td><Money v={Number(l.debit) - Number(l.credit)} /></Td>
                  <Td>{fmtDate(m.statement_date)}</Td>
                  <Td>
                    {allow('accounting', 'edit') && (
                      <form action={removeMatch}>
                        <input type="hidden" name="box" value={box ?? ''} />
                        <input type="hidden" name="date" value={date} />
                        <input type="hidden" name="balance" value={balance ?? ''} />
                        <input type="hidden" name="line" value={m.line_id} />
                        <button className="min-h-9 text-xs font-semibold text-red-700">{t('إلغاء المطابقة')}</button>
                      </form>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      )}
    </>
  )
}
