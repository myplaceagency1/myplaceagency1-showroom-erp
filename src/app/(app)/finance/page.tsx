import Link from 'next/link'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Field, Flash, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { PrintButton } from '@/components/print-button'
import { dbError, flash, num, str } from '@/lib/form'
import { fmtDate } from '@/lib/format'
import { todayLocal } from '@/lib/tz'

const KIND: Record<string, string> = {
  capital_in: 'إيداع رأس مال',
  capital_out: 'سحب من رأس المال',
  drawing: 'مسحوبات شريك',
  custody_out: 'صرف عهدة لموظف',
  custody_settle: 'تسوية عهدة بفواتير مصروف',
  custody_return: 'رد باقي العهدة',
  advance_out: 'سلفة لموظف',
  advance_repay: 'سداد سلفة',
}
const TABS: Record<string, { title: string; kinds: string[] }> = {
  partners: { title: 'الشركاء ورأس المال', kinds: ['capital_in', 'capital_out', 'drawing'] },
  custody: { title: 'العهد', kinds: ['custody_out', 'custody_settle', 'custody_return'] },
  advances: { title: 'السلف', kinds: ['advance_out', 'advance_repay'] },
}

async function createDoc(fd: FormData) {
  'use server'
  const { supabase, tenantId, allow } = await getContext()
  const tab = str(fd, 'tab') ?? 'partners'
  const back = `/finance?tab=${tab}`
  const kind = str(fd, 'kind')!
  const { data, error } = await supabase
    .from('finance_docs')
    .insert({
      tenant_id: tenantId,
      kind,
      party_id: str(fd, 'party_id'),
      cash_box_id: kind === 'custody_settle' ? null : str(fd, 'cash_box_id'),
      expense_account_id: kind === 'custody_settle' ? str(fd, 'expense_account_id') : null,
      amount: num(fd, 'amount'),
      doc_date: str(fd, 'doc_date') ?? todayLocal(),
      notes: str(fd, 'notes'),
    })
    .select('id')
    .single()
  if (error) flash(back, 'error', dbError(error))
  if (allow('payments', 'post')) {
    const { error: e2 } = await supabase.rpc('post_finance_doc', { p_id: data.id })
    if (e2) flash(back, 'error', dbError(e2))
    flash(back, 'ok', 'اتسجل واترحّل')
  }
  flash(back, 'ok', 'اتسجل ومستني اعتماد المدير أو المحاسب')
}

async function decide(fd: FormData) {
  'use server'
  const { supabase } = await getContext()
  const back = `/finance?tab=${str(fd, 'tab') ?? 'partners'}`
  const { error } = await supabase.rpc(str(fd, 'do') === 'post' ? 'post_finance_doc' : 'reject_finance_doc', { p_id: str(fd, 'id') })
  if (error) flash(back, 'error', dbError(error))
  revalidatePath('/finance')
  flash(back, 'ok', 'تم')
}

export default async function FinancePage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('cash_boxes') && !allow('payments', 'create')) redirect('/dashboard')
  const tab = sp.tab && sp.tab in TABS ? sp.tab : 'partners'
  const cfg = TABS[tab]
  const [{ data: bal }, { data: docs }, { data: parties }, { data: boxes }, { data: expAccs }] = await Promise.all([
    supabase.rpc('finance_balances', { p_tenant: tenantId }),
    supabase
      .from('finance_docs')
      .select('id, kind, amount, doc_date, notes, status, party:parties!finance_docs_tenant_id_party_id_fkey(name)')
      .eq('tenant_id', tenantId)
      .in('kind', cfg.kinds)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('parties').select('id, name, is_partner, is_employee').eq('tenant_id', tenantId).order('name'),
    supabase.from('cash_boxes').select('id, name').eq('tenant_id', tenantId).order('name'),
    supabase.from('accounts').select('id, code, name').eq('tenant_id', tenantId).eq('type', 'expense').order('code'),
  ])
  type B = { party_id: string; name: string; capital: number; drawings: number; custody: number; advances: number }
  const rows = ((bal ?? []) as B[]).filter((b) =>
    tab === 'partners' ? Number(b.capital) || Number(b.drawings) : tab === 'custody' ? Number(b.custody) : Number(b.advances),
  )
  const preferred = (p: { is_partner: boolean; is_employee: boolean }) => (tab === 'partners' ? p.is_partner : p.is_employee)
  const plist = [...(parties ?? [])].sort((a, b) => Number(preferred(b)) - Number(preferred(a)))
  const canPost = allow('payments', 'post')

  return (
    <>
      <PageHeader
        title={t('رأس المال والعهد والسلف')}
        subtitle={t('كل نوع في حساب لوحده: رأس مال ومسحوبات كل شريك، وعهدة وسلفة كل موظف')}
        actions={<PrintButton />}
      />
      <div className="mb-6 flex gap-1 rounded-xl border border-gray-200 bg-white p-1 text-sm print:hidden">
        {Object.entries(TABS).map(([k, v]) => (
          <Link key={k} href={`/finance?tab=${k}`} className={`rounded-lg px-4 py-2 font-medium ${tab === k ? 'bg-brand-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            {t(v.title)}
          </Link>
        ))}
      </div>
      <Flash sp={sp} />

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card title={t(tab === 'partners' ? 'حساب كل شريك' : tab === 'custody' ? 'العهد اللي مع الموظفين' : 'السلف على الموظفين')}>
            <Table
              head={
                tab === 'partners'
                  ? [t('الشريك'), t('رأس المال'), t('المسحوبات'), t('الصافي')]
                  : [t('الموظف'), t(tab === 'custody' ? 'العهدة اللي معاه' : 'السلفة المتبقية')]
              }
              empty={!rows.length}
            >
              {rows.map((r) => (
                <tr key={r.party_id}>
                  <Td>
                    <Link href={`/parties/${r.party_id}`} className="font-medium text-brand-700 hover:underline">
                      {r.name}
                    </Link>
                  </Td>
                  {tab === 'partners' ? (
                    <>
                      <Td>
                        <Money v={r.capital} />
                      </Td>
                      <Td>
                        <Money v={r.drawings} />
                      </Td>
                      <Td className="font-semibold">
                        <Money v={Number(r.capital) - Number(r.drawings)} />
                      </Td>
                    </>
                  ) : (
                    <Td className="font-semibold">
                      <Money v={tab === 'custody' ? r.custody : r.advances} />
                    </Td>
                  )}
                </tr>
              ))}
            </Table>
          </Card>

          <Card title={t('الحركات')}>
            <Table head={[t('التاريخ'), t('النوع'), t('الطرف'), t('المبلغ'), t('البيان'), t('الحالة'), '']} empty={!docs?.length}>
              {(docs ?? []).map((d) => (
                <tr key={d.id}>
                  <Td>{fmtDate(d.doc_date)}</Td>
                  <Td>{t(KIND[d.kind])}</Td>
                  <Td>{(d.party as unknown as { name: string } | null)?.name}</Td>
                  <Td>
                    <Money v={d.amount} />
                  </Td>
                  <Td className="max-w-48 truncate text-gray-600">{d.notes}</Td>
                  <Td>
                    <Badge tone={d.status === 'posted' ? 'green' : d.status === 'rejected' ? 'red' : 'amber'}>
                      {t(d.status === 'posted' ? 'مترحّل' : d.status === 'rejected' ? 'مرفوض' : 'مستني اعتماد')}
                    </Badge>
                  </Td>
                  <Td>
                    {d.status === 'draft' && canPost && (
                      <div className="flex gap-1">
                        {(['post', 'reject'] as const).map((x) => (
                          <form key={x} action={decide}>
                            <input type="hidden" name="id" value={d.id} />
                            <input type="hidden" name="tab" value={tab} />
                            <input type="hidden" name="do" value={x} />
                            <SubmitButton variant={x === 'post' ? 'primary' : 'secondary'} className="px-2 py-1 text-xs">
                              {t(x === 'post' ? 'اعتماد' : 'رفض')}
                            </SubmitButton>
                          </form>
                        ))}
                      </div>
                    )}
                  </Td>
                </tr>
              ))}
            </Table>
          </Card>
        </div>

        {allow('payments', 'create') && (
          <Card title={t('حركة جديدة')}>
            <form action={createDoc} className="space-y-3">
              <input type="hidden" name="tab" value={tab} />
              <Field label={t('النوع')}>
                <select name="kind" className={inputCls}>
                  {cfg.kinds.map((k) => (
                    <option key={k} value={k}>
                      {t(KIND[k])}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t(tab === 'partners' ? 'الشريك' : 'الموظف')} hint={t(tab === 'partners' ? 'الأطراف المعلّمة كشركاء بتظهر الأول' : 'الموظفين بيظهروا الأول')}>
                <select name="party_id" required className={inputCls}>
                  {plist.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('الخزنة / البنك')} hint={tab === 'custody' ? t('مش مطلوبة في تسوية العهدة') : undefined}>
                <select name="cash_box_id" className={inputCls}>
                  {(boxes ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </Field>
              {tab === 'custody' && (
                <Field label={t('بند المصروف (لتسوية العهدة بس)')}>
                  <select name="expense_account_id" className={inputCls}>
                    {(expAccs ?? []).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} · {t(a.name)}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('المبلغ')}>
                  <input name="amount" type="number" step="0.01" min={0.01} required className={inputCls} />
                </Field>
                <Field label={t('التاريخ')}>
                  <input name="doc_date" type="date" defaultValue={todayLocal()} className={inputCls} />
                </Field>
              </div>
              <Field label={t('البيان')}>
                <input name="notes" className={inputCls} />
              </Field>
              <SubmitButton>{t(canPost ? 'تسجيل وترحيل' : 'تسجيل وإرسال للاعتماد')}</SubmitButton>
            </form>
          </Card>
        )}
      </div>
    </>
  )
}
