import { getT } from '@/lib/i18n'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { methodLabel } from '@/lib/labels'
import { fmtDate } from '@/lib/format'
import { listBoxes } from '@/lib/lookups'
import { deleteDraftPayment, reversePayment } from './actions'

export default async function PaymentsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  let q = supabase
    .from('payments')
    .select('*, party:parties!payments_tenant_id_party_id_fkey(id, name), box:cash_boxes!payments_tenant_id_cash_box_id_fkey(name), account:accounts!payments_tenant_id_expense_account_id_fkey(name)')
    .eq('tenant_id', tenantId)
    .order('payment_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(300)
  if (sp.direction) q = q.eq('direction', sp.direction)
  if (sp.box) q = q.eq('cash_box_id', sp.box)
  if (sp.from) q = q.gte('payment_date', sp.from)
  if (sp.to) q = q.lte('payment_date', sp.to)
  const [{ data: rows }, boxes] = await Promise.all([q, listBoxes(supabase, tenantId)])
  const post = allow('payments', 'post')

  const entryIds = (rows ?? []).filter((r) => r.journal_entry_id).map((r) => r.journal_entry_id)
  const { data: reversals } = entryIds.length
    ? await supabase.from('journal_entries').select('reverses_entry_id').in('reverses_entry_id', entryIds)
    : { data: [] }
  const reversed = new Set((reversals ?? []).map((r) => r.reverses_entry_id))

  return (
    <>
      <PageHeader
        title={t('سندات القبض والصرف')}
        actions={
          allow('payments', 'create') && (
            <>
              <LinkButton href="/payments/new?direction=in">{t('قبض')}</LinkButton>
              <LinkButton href="/payments/new?direction=out" variant="secondary">
                {t('صرف لطرف')}
              </LinkButton>
              <LinkButton href="/payments/new?direction=out&kind=expense" variant="secondary">
                {t('طلب صرف مصروف عام')}
              </LinkButton>
            </>
          )
        }
      />
      <Flash sp={sp} />
      <Card>
        <form className="mb-4 flex flex-wrap items-end gap-2">
          <select name="direction" defaultValue={sp.direction ?? ''} className={`${inputCls} max-w-[9rem]`}>
            <option value="">{t('قبض وصرف')}</option>
            <option value="in">{t('قبض')}</option>
            <option value="out">{t('صرف')}</option>
          </select>
          <select name="box" defaultValue={sp.box ?? ''} className={`${inputCls} max-w-[12rem]`}>
            <option value="">{t('كل الخزن')}</option>
            {boxes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <input type="date" name="from" defaultValue={sp.from} className={`${inputCls} max-w-[10rem]`} />
          <input type="date" name="to" defaultValue={sp.to} className={`${inputCls} max-w-[10rem]`} />
          <button className="rounded-lg border border-gray-300 px-4 py-2 text-sm">{t('عرض')}</button>
        </form>
        <Table head={[t('التاريخ'), t('النوع'), t('الطرف'), t('المبلغ'), t('الطريقة'), t('الخزنة'), t('البيان'), t('الحالة'), '']} empty={!rows?.length}>
          {(rows ?? []).map((r) => {
            const party = r.party as { id: string; name: string } | null
            const account = r.account as { name: string } | null
            return (
              <tr key={r.id}>
                <Td>{fmtDate(r.payment_date)}</Td>
                <Td>
                  <Badge tone={r.direction === 'in' ? 'green' : 'amber'}>{r.direction === 'in' ? t('قبض') : t('صرف')}</Badge>
                </Td>
                <Td>
                  {party ? (
                    <Link href={`/parties/${party.id}`} className="text-brand-700">
                      {party.name}
                    </Link>
                  ) : (
                    <Badge>{account?.name}</Badge>
                  )}
                </Td>
                <Td className="font-semibold">
                  <Money v={r.amount} />
                </Td>
                <Td>{t(methodLabel[r.method])}</Td>
                <Td>{(r.box as { name: string }).name}</Td>
                <Td className="max-w-[16rem] truncate text-gray-600">
                  {r.notes}
                  {r.reference && <span className="ms-1 text-xs">({r.reference})</span>}
                  {r.sale_id && (
                    <Link href={`/sales/${r.sale_id}`} className="ms-2 text-xs text-brand-700">
                      {t('البيع')}
                    </Link>
                  )}
                </Td>
                <Td>
                  <Badge tone={reversed.has(r.journal_entry_id) || r.status === 'cancelled' ? 'red' : r.status === 'draft' ? 'amber' : 'green'}>
                    {reversed.has(r.journal_entry_id)
                      ? t('معكوس')
                      : r.status === 'draft'
                        ? r.direction === 'in' ? t('مستني تأكيد الاستلام') : t('مستني الاعتماد')
                        : r.status === 'cancelled' ? t('مرفوض') : r.direction === 'in' ? t('اتأكد الاستلام') : t('اتصرف')}
                  </Badge>
                  {r.rejected_reason && <div className="mt-1 text-xs text-red-700">{r.rejected_reason}</div>}
                </Td>
                <Td>
                  {post && r.status === 'draft' && (
                    <div className="flex gap-3">
                      <Link href="/approvals" className="text-xs font-semibold text-brand-700">
                        {t('الموافقات')}
                      </Link>
                      <form action={deleteDraftPayment}>
                        <input type="hidden" name="payment_id" value={r.id} />
                        <button className="text-xs text-red-700">{t('مسح')}</button>
                      </form>
                    </div>
                  )}
                  {r.direction === 'in' && r.status === 'posted' && !reversed.has(r.journal_entry_id) && (
                    <Link href={`/payments/${r.id}/receipt`} className="block text-xs font-semibold text-brand-700">
                      {t('إيصال')}
                    </Link>
                  )}
                  {post && r.status === 'posted' && !reversed.has(r.journal_entry_id) && (
                    <form action={reversePayment}>
                      <input type="hidden" name="entry_id" value={r.journal_entry_id} />
                      <button className="text-xs text-red-700">{t('عكس')}</button>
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
