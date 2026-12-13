import Link from 'next/link'
import { can, getContext } from '@/lib/context'
import { Badge, Card, Field, Flash, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { docStatusLabel, docStatusTone } from '@/lib/labels'
import { fmtDate, today } from '@/lib/format'
import { dbError, flash, num, str } from '@/lib/form'

async function createSettlement(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const party = str(fd, 'party_id')
  const amount = num(fd, 'amount')
  if (!party || !amount) flash('/settlements', 'error', 'اختار الطرف واكتب المبلغ')
  const { data, error } = await supabase
    .from('settlements')
    .insert({ tenant_id: tenantId, party_id: party, amount, settlement_date: str(fd, 'date') ?? today(), notes: str(fd, 'notes') })
    .select('id')
    .single()
  if (error) flash('/settlements', 'error', dbError(error))
  const { error: e2 } = await supabase.rpc('post_settlement', { p_id: data.id })
  if (e2) flash('/settlements', 'error', `اتسجلت مسودة وما اترحّلتش: ${dbError(e2)}`)
  flash('/settlements', 'ok', 'اترحّلت المقاصة')
}

export default async function SettlementsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  const { supabase, tenantId, role } = await getContext()
  const [{ data: rows }, { data: candidates }] = await Promise.all([
    supabase
      .from('settlements')
      .select('*, party:parties!settlements_tenant_id_party_id_fkey(id, name)')
      .eq('tenant_id', tenantId)
      .order('settlement_date', { ascending: false }),
    supabase
      .from('party_balances')
      .select('party_id, name, receivable, payable')
      .eq('tenant_id', tenantId)
      .gt('receivable', 0)
      .gt('payable', 0)
      .order('name'),
  ])
  const chosen = (candidates ?? []).find((c) => c.party_id === sp.party) ?? candidates?.[0]
  const suggested = chosen ? Math.min(Number(chosen.receivable), Number(chosen.payable)) : undefined

  return (
    <>
      <PageHeader
        title="المقاصة"
        subtitle="لما يكون ليك عند طرف ولطرف عندك في نفس الوقت (زي معرض تاني)، المقاصة بتقفل الجزء المشترك من غير ما فلوس تتحرك"
      />
      <Flash sp={sp} />
      {can.post(role) && (
        <Card title="مقاصة جديدة" className="mb-6 max-w-3xl">
          {candidates?.length ? (
            <form action={createSettlement} className="grid gap-4 sm:grid-cols-2">
              <Field label="الطرف">
                <select name="party_id" defaultValue={chosen?.party_id} className={inputCls}>
                  {candidates.map((c) => (
                    <option key={c.party_id} value={c.party_id}>
                      {c.name} — لينا {Number(c.receivable).toLocaleString('en')} / علينا {Number(c.payable).toLocaleString('en')}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="المبلغ" hint="الأقل بين اللي لينا واللي علينا">
                <input name="amount" type="number" min={0} step="0.01" required defaultValue={suggested} className={inputCls} />
              </Field>
              <Field label="التاريخ">
                <input name="date" type="date" defaultValue={today()} className={inputCls} />
              </Field>
              <Field label="ملاحظات">
                <input name="notes" className={inputCls} />
              </Field>
              <div>
                <SubmitButton>ترحيل المقاصة</SubmitButton>
              </div>
            </form>
          ) : (
            <p className="text-sm text-gray-500">مفيش طرف دلوقتي ليك عنده وعليك له في نفس الوقت.</p>
          )}
        </Card>
      )}
      <Card title="المقاصات السابقة">
        <Table head={['التاريخ', 'الطرف', 'المبلغ', 'ملاحظات', 'الحالة']} empty={!rows?.length}>
          {(rows ?? []).map((r) => (
            <tr key={r.id}>
              <Td>{fmtDate(r.settlement_date)}</Td>
              <Td>
                <Link href={`/parties/${(r.party as { id: string }).id}`} className="text-brand-700">
                  {(r.party as { name: string }).name}
                </Link>
              </Td>
              <Td>
                <Money v={r.amount} />
              </Td>
              <Td className="text-gray-600">{r.notes}</Td>
              <Td>
                <Badge tone={docStatusTone[r.status]}>{docStatusLabel[r.status]}</Badge>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
