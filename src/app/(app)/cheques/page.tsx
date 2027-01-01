import { allRows } from '@/lib/all-rows'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Field, Flash, Money, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { InstitutionList } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { PrintButton } from '@/components/print-button'
import { dbError, flash, num, str } from '@/lib/form'
import { fmtDate } from '@/lib/format'
import { addDays, todayLocal } from '@/lib/tz'

async function register(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  if (!str(fd, 'due_date')) flash('/cheques', 'error', 'اكتب تاريخ الاستحقاق')
  const { error } = await supabase.rpc('register_cheque', {
    p_tenant: tenantId,
    p_direction: str(fd, 'direction'),
    p_party: str(fd, 'party_id'),
    p_no: str(fd, 'cheque_no'),
    p_bank: str(fd, 'bank_name'),
    p_amount: num(fd, 'amount'),
    p_issue: str(fd, 'issue_date'),
    p_due: str(fd, 'due_date'),
    p_car: null,
    p_notes: str(fd, 'notes'),
  })
  if (error) flash('/cheques', 'error', dbError(error))
  flash('/cheques', 'ok', 'الشيك اتسجل')
}

async function settle(fd: FormData) {
  'use server'
  const { supabase } = await getContext()
  const { error } = await supabase.rpc('settle_cheque', {
    p_id: str(fd, 'id'),
    p_action: str(fd, 'action'),
    p_box: str(fd, 'cash_box_id'),
    p_date: str(fd, 'date') ?? todayLocal(),
  })
  if (error) flash('/cheques', 'error', dbError(error))
  revalidatePath('/cheques')
  flash('/cheques', 'ok', 'الشيك اتحدث')
}

type Q = {
  id: string
  direction: 'in' | 'out'
  cheque_no: string
  bank_name: string | null
  amount: number
  issue_date: string
  due_date: string
  status: string
  notes: string | null
  party: { id: string; name: string } | null
}

const statusLabel: Record<string, string> = { pending: 'تحت التحصيل', cleared: 'اتصرف', bounced: 'رجع', cancelled: 'اتلغى' }
const statusTone: Record<string, 'amber' | 'green' | 'red' | 'gray'> = { pending: 'amber', cleared: 'green', bounced: 'red', cancelled: 'gray' }

export default async function ChequesPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('payments') && !allow('cash_boxes')) redirect('/dashboard')
  const dir = sp.d === 'out' ? 'out' : 'in'
  const st = sp.s ?? 'pending'
  let q = supabase
    .from('cheques')
    .select('id, direction, cheque_no, bank_name, amount, issue_date, due_date, status, notes, party:parties!cheques_tenant_id_party_id_fkey(id, name)')
    .eq('tenant_id', tenantId)
    .eq('direction', dir)
    .order('due_date')
    .limit(500)
  if (st !== 'all') q = q.eq('status', st)
  const [{ data }, { data: pending }, { data: parties }, { data: boxes }] = await Promise.all([
    q,
    allRows<{ direction: string; amount: number; due_date: string }>(() => supabase.from('cheques').select('direction, amount, due_date').eq('tenant_id', tenantId).eq('status', 'pending')),
    allRows<{ id: string; name: string }>(() => supabase.from('parties').select('id, name').eq('tenant_id', tenantId).order('name')),
    supabase.from('cash_boxes').select('id, name, kind').eq('tenant_id', tenantId).order('name'),
  ])
  const rows = (data ?? []) as unknown as Q[]
  const today = todayLocal()
  const week = addDays(today, 7)
  const sum = (f: (x: { direction: string; amount: number; due_date: string }) => boolean) => (pending ?? []).filter(f).reduce((s, x) => s + Number(x.amount), 0)
  const canPost = allow('payments', 'post')
  const banks = (boxes ?? []).filter((b) => b.kind === 'bank')
  const boxList = banks.length ? banks : boxes ?? []

  return (
    <>
      <PageHeader title={t('الشيكات')} subtitle={t('أوراق القبض من العملاء وأوراق الدفع للموردين والمعارض، بتواريخ استحقاقها')} actions={<PrintButton />} />
      <Flash sp={sp} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat icon="in" tone="green" label={t('شيكات لينا تحت التحصيل')} value={<Money v={sum((x) => x.direction === 'in')} />} />
        <Stat icon="clock" tone="amber" label={t('لينا مستحقة الأسبوع ده')} value={<Money v={sum((x) => x.direction === 'in' && x.due_date <= week)} />} />
        <Stat icon="out" tone="red" label={t('شيكات علينا لسه ماتصرفتش')} value={<Money v={sum((x) => x.direction === 'out')} />} />
        <Stat icon="clock" tone="red" label={t('علينا مستحقة الأسبوع ده')} value={<Money v={sum((x) => x.direction === 'out' && x.due_date <= week)} />} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div>
          <div className="mb-4 flex flex-wrap gap-2 text-sm print:hidden">
            {(
              [
                ['in', 'أوراق قبض (لينا)'],
                ['out', 'أوراق دفع (علينا)'],
              ] as const
            ).map(([k, l]) => (
              <Link key={k} href={`/cheques?d=${k}&s=${st}`} className={`rounded-lg px-4 py-2 font-medium ${dir === k ? 'bg-brand-600 text-white' : 'border border-gray-300 bg-white text-gray-600'}`}>
                {t(l)}
              </Link>
            ))}
            <span className="mx-1 w-px bg-gray-200" />
            {['pending', 'cleared', 'bounced', 'all'].map((k) => (
              <Link key={k} href={`/cheques?d=${dir}&s=${k}`} className={`rounded-lg px-3 py-2 ${st === k ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900' : 'text-gray-600 hover:bg-gray-100'}`}>
                {t(k === 'all' ? 'الكل' : statusLabel[k])}
              </Link>
            ))}
          </div>
          <Table head={[t('الاستحقاق'), t('رقم الشيك'), t('البنك'), t(dir === 'in' ? 'من' : 'لـ'), t('المبلغ'), t('الحالة'), '']} empty={!rows.length}>
            {rows.map((c) => {
              const overdue = c.status === 'pending' && c.due_date < today
              const soon = c.status === 'pending' && c.due_date <= week
              return (
                <tr key={c.id}>
                  <Td className={overdue ? 'font-semibold text-red-700' : soon ? 'text-amber-700' : ''}>
                    {fmtDate(c.due_date)}
                    {overdue && <div className="text-xs">{t('فات ميعاده')}</div>}
                  </Td>
                  <Td className="tabular-nums">
                    <span dir="ltr">{c.cheque_no}</span>
                  </Td>
                  <Td>{c.bank_name ?? '—'}</Td>
                  <Td>
                    {c.party && (
                      <Link href={`/parties/${c.party.id}`} className="hover:underline">
                        {c.party.name}
                      </Link>
                    )}
                  </Td>
                  <Td className="font-semibold">
                    <Money v={c.amount} />
                  </Td>
                  <Td>
                    <Badge tone={statusTone[c.status]}>{t(statusLabel[c.status])}</Badge>
                  </Td>
                  <Td>
                    {c.status === 'pending' && canPost && (
                      <details className="text-xs print:hidden">
                        <summary className="cursor-pointer text-brand-700">{t('إجراء')}</summary>
                        <div className="mt-2 space-y-2">
                          <form action={settle} className="flex flex-wrap gap-1">
                            <input type="hidden" name="id" value={c.id} />
                            <input type="hidden" name="action" value="clear" />
                            <select name="cash_box_id" className={`${inputCls} w-auto py-1 text-xs`}>
                              {boxList.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.name}
                                </option>
                              ))}
                            </select>
                            <SubmitButton className="px-2 py-1 text-xs">{t(c.direction === 'in' ? 'اتحصّل' : 'اتصرف')}</SubmitButton>
                          </form>
                          <div className="flex gap-1">
                            {(['bounce', 'cancel'] as const).map((a) => (
                              <form key={a} action={settle}>
                                <input type="hidden" name="id" value={c.id} />
                                <input type="hidden" name="action" value={a} />
                                <SubmitButton variant={a === 'bounce' ? 'danger' : 'secondary'} className="px-2 py-1 text-xs" confirm={t(a === 'bounce' ? 'الشيك رجع؟ المبلغ هيرجع على حساب الطرف' : 'إلغاء الشيك؟')}>
                                  {t(a === 'bounce' ? 'رجع' : 'إلغاء')}
                                </SubmitButton>
                              </form>
                            ))}
                          </div>
                        </div>
                      </details>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
          <p className="mt-3 text-xs text-gray-500 print:hidden">
            {t('تسجيل شيك من عميل بيقلل مديونيته على طول ويحطه في أوراق القبض. لما يتحصّل بيدخل البنك، ولو رجع المبلغ بيرجع على حسابه تاني.')}
          </p>
        </div>

        {canPost && (
          <Card title={t('تسجيل شيك')}>
            <form action={register} className="space-y-3">
              <Field label={t('النوع')}>
                <select name="direction" defaultValue={dir} className={inputCls}>
                  <option value="in">{t('شيك لينا (استلمناه)')}</option>
                  <option value="out">{t('شيك علينا (أصدرناه)')}</option>
                </select>
              </Field>
              <Field label={t('الطرف')}>
                <select name="party_id" required className={inputCls}>
                  {(parties ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('رقم الشيك')}>
                  <input name="cheque_no" required dir="ltr" className={inputCls} />
                </Field>
                <Field label={t('البنك')}>
                  <input name="bank_name" list="banks" autoComplete="off" placeholder={t('اختار أو اكتب')} className={inputCls} />
                  <InstitutionList id="banks" />
                </Field>
                <Field label={t('المبلغ')}>
                  <input name="amount" type="number" step="0.01" min={0.01} required className={inputCls} />
                </Field>
                <Field label={t('تاريخ الاستحقاق')}>
                  <input name="due_date" type="date" required className={inputCls} />
                </Field>
              </div>
              <Field label={t('تاريخ الاستلام / الإصدار')}>
                <input name="issue_date" type="date" defaultValue={today} className={inputCls} />
              </Field>
              <Field label={t('ملاحظات')}>
                <input name="notes" className={inputCls} />
              </Field>
              <SubmitButton>{t('تسجيل الشيك')}</SubmitButton>
            </form>
          </Card>
        )}
      </div>
    </>
  )
}
