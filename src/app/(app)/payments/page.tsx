import Link from 'next/link'
import { can, getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { docStatusLabel, docStatusTone, methodLabel } from '@/lib/labels'
import { fmtDate } from '@/lib/format'
import { listBoxes } from '@/lib/lookups'
import { deleteDraftPayment, postPayment, reversePayment } from './actions'

export default async function PaymentsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  const { supabase, tenantId, role } = await getContext()
  let q = supabase
    .from('payments')
    .select('*, party:parties!payments_tenant_id_party_id_fkey(id, name), box:cash_boxes!payments_tenant_id_cash_box_id_fkey(name)')
    .eq('tenant_id', tenantId)
    .order('payment_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(300)
  if (sp.direction) q = q.eq('direction', sp.direction)
  if (sp.box) q = q.eq('cash_box_id', sp.box)
  if (sp.from) q = q.gte('payment_date', sp.from)
  if (sp.to) q = q.lte('payment_date', sp.to)
  const [{ data: rows }, boxes] = await Promise.all([q, listBoxes(supabase, tenantId)])
  const post = can.post(role)

  const entryIds = (rows ?? []).filter((r) => r.journal_entry_id).map((r) => r.journal_entry_id)
  const { data: reversals } = entryIds.length
    ? await supabase.from('journal_entries').select('reverses_entry_id').in('reverses_entry_id', entryIds)
    : { data: [] }
  const reversed = new Set((reversals ?? []).map((r) => r.reverses_entry_id))

  return (
    <>
      <PageHeader
        title="المقبوضات والمدفوعات"
        actions={
          can.operate(role) && (
            <>
              <LinkButton href="/payments/new?direction=in">قبض</LinkButton>
              <LinkButton href="/payments/new?direction=out" variant="secondary">
                صرف
              </LinkButton>
            </>
          )
        }
      />
      <Flash sp={sp} />
      <Card>
        <form className="mb-4 flex flex-wrap items-end gap-2">
          <select name="direction" defaultValue={sp.direction ?? ''} className={`${inputCls} max-w-[9rem]`}>
            <option value="">قبض وصرف</option>
            <option value="in">قبض</option>
            <option value="out">صرف</option>
          </select>
          <select name="box" defaultValue={sp.box ?? ''} className={`${inputCls} max-w-[12rem]`}>
            <option value="">كل الخزن</option>
            {boxes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <input type="date" name="from" defaultValue={sp.from} className={`${inputCls} max-w-[10rem]`} />
          <input type="date" name="to" defaultValue={sp.to} className={`${inputCls} max-w-[10rem]`} />
          <button className="rounded-lg border border-gray-300 px-4 py-2 text-sm">عرض</button>
        </form>
        <Table head={['التاريخ', 'النوع', 'الطرف', 'المبلغ', 'الطريقة', 'الخزنة', 'البيان', 'الحالة', '']} empty={!rows?.length}>
          {(rows ?? []).map((r) => {
            const party = r.party as { id: string; name: string }
            return (
              <tr key={r.id}>
                <Td>{fmtDate(r.payment_date)}</Td>
                <Td>
                  <Badge tone={r.direction === 'in' ? 'green' : 'amber'}>{r.direction === 'in' ? 'قبض' : 'صرف'}</Badge>
                </Td>
                <Td>
                  <Link href={`/parties/${party.id}`} className="text-brand-700">
                    {party.name}
                  </Link>
                </Td>
                <Td className="font-semibold">
                  <Money v={r.amount} />
                </Td>
                <Td>{methodLabel[r.method]}</Td>
                <Td>{(r.box as { name: string }).name}</Td>
                <Td className="max-w-[16rem] truncate text-gray-600">
                  {r.notes}
                  {r.reference && <span className="mr-1 text-xs">({r.reference})</span>}
                  {r.sale_id && (
                    <Link href={`/sales/${r.sale_id}`} className="mr-2 text-xs text-brand-700">
                      البيع
                    </Link>
                  )}
                </Td>
                <Td>
                  <Badge tone={reversed.has(r.journal_entry_id) ? 'red' : docStatusTone[r.status]}>
                    {reversed.has(r.journal_entry_id) ? 'معكوس' : docStatusLabel[r.status]}
                  </Badge>
                </Td>
                <Td>
                  {post && r.status === 'draft' && (
                    <div className="flex gap-3">
                      <form action={postPayment}>
                        <input type="hidden" name="payment_id" value={r.id} />
                        <button className="text-xs font-semibold text-brand-700">ترحيل</button>
                      </form>
                      <form action={deleteDraftPayment}>
                        <input type="hidden" name="payment_id" value={r.id} />
                        <button className="text-xs text-red-700">مسح</button>
                      </form>
                    </div>
                  )}
                  {post && r.status === 'posted' && !reversed.has(r.journal_entry_id) && (
                    <form action={reversePayment}>
                      <input type="hidden" name="entry_id" value={r.journal_entry_id} />
                      <button className="text-xs text-red-700">عكس</button>
                    </form>
                  )}
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
