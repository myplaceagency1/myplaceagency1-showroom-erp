import { getT, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { listBoxes, listBranches } from '@/lib/lookups'
import { Card, Field, Flash, Money, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { BoxSelect, InstitutionList } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { boxKindLabel } from '@/lib/labels'
import { fmtMoney, today } from '@/lib/format'
import { dbError, flash, num, str } from '@/lib/form'
import Link from 'next/link'

async function addBox(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const name = str(fd, 'name')
  if (!name) flash('/cash-boxes', 'error', 'اكتب اسم الخزنة')
  const { error } = await supabase.rpc('add_cash_box', {
    p_tenant: tenantId,
    p_name: name,
    p_kind: str(fd, 'kind') ?? 'cash',
    p_branch: str(fd, 'branch_id'),
  })
  if (error) flash('/cash-boxes', 'error', dbError(error))
  flash('/cash-boxes', 'ok', 'اتضافت الخزنة')
}

async function transfer(fd: FormData) {
  'use server'
  const { supabase } = await getContext()
  const { error } = await supabase.rpc('transfer_between_boxes', {
    p_from: str(fd, 'from'),
    p_to: str(fd, 'to'),
    p_amount: num(fd, 'amount'),
    p_date: str(fd, 'date') ?? today(),
    p_notes: str(fd, 'notes'),
  })
  if (error) flash('/cash-boxes', 'error', dbError(error))
  flash('/cash-boxes', 'ok', 'اتعمل التحويل')
}

export default async function CashBoxesPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  const [{ data: rows }, boxes, branches] = await Promise.all([
    supabase.from('cash_box_balances').select('*').eq('tenant_id', tenantId).order('name'),
    listBoxes(supabase, tenantId),
    listBranches(supabase, tenantId),
  ])
  const total = (rows ?? []).reduce((a, r) => a + Number(r.balance), 0)

  return (
    <>
      <PageHeader title={t('الخزائن والحسابات البنكية')} />
      <Flash sp={sp} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3">
        <Stat label={t('إجمالي النقدية')} value={fmtMoney(total)} />
      </div>
      <Card title={t('الأرصدة')} className="mb-6">
        <Table head={[t('الخزنة'), t('النوع'), t('الرصيد'), '']} empty={!rows?.length}>
          {(rows ?? []).map((r) => (
            <tr key={r.cash_box_id}>
              <Td className="font-semibold">{r.name}</Td>
              <Td>{t(boxKindLabel[r.kind])}</Td>
              <Td className="font-semibold">
                <Money v={r.balance} />
              </Td>
              <Td>
                <Link href={`/payments?box=${r.cash_box_id}`} className="text-xs text-brand-700">
                  {t('الحركات')}
                </Link>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        {allow('cash_boxes', 'post') && boxes.length > 1 && (
          <Card title={t('تحويل بين خزنتين')}>
            <form action={transfer} className="grid gap-4 sm:grid-cols-2">
              <Field label={t('من')}>
                <BoxSelect name="from" boxes={boxes} />
              </Field>
              <Field label={t('إلى')}>
                <select name="to" className={inputCls} defaultValue={boxes[1]?.id}>
                  {boxes.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('المبلغ')}>
                <input name="amount" type="number" min={0} step="0.01" required className={inputCls} />
              </Field>
              <Field label={t('التاريخ')}>
                <input name="date" type="date" defaultValue={today()} className={inputCls} />
              </Field>
              <div className="sm:col-span-2">
                <Field label={t('ملاحظات')}>
                  <input name="notes" className={inputCls} />
                </Field>
              </div>
              <div>
                <SubmitButton>{t('تحويل')}</SubmitButton>
              </div>
            </form>
          </Card>
        )}
        {allow('cash_boxes', 'create') && (
          <Card title={t('خزنة أو حساب جديد')}>
            <form action={addBox} className="grid gap-4 sm:grid-cols-2">
              <Field label={t('الاسم')}>
                <InstitutionList id="banks" />
                <input name="name" list="banks" autoComplete="off" required placeholder={t('بنك مصر - جاري')} className={inputCls} />
              </Field>
              <Field label={t('النوع')}>
                <select name="kind" className={inputCls}>
                  {Object.entries(tm(t, boxKindLabel)).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('الفرع')}>
                <select name="branch_id" className={inputCls}>
                  <option value="">{t('كل الفروع')}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="flex items-end">
                <SubmitButton>{t('إضافة')}</SubmitButton>
              </div>
            </form>
          </Card>
        )}
      </div>
    </>
  )
}
