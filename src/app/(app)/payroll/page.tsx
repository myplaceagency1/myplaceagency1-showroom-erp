import { NavIcon } from '@/components/nav-icon'
import { getLang, getT, tm, tf } from '@/lib/i18n'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { listBoxes } from '@/lib/lookups'
import { Badge, Card, Flash, Money, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { BoxSelect } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { commissionTypeLabel } from '@/lib/labels'
import { fmtMoney, today } from '@/lib/format'
import { dbError, flash, num, str } from '@/lib/form'

const back = (period?: string | null) => `/payroll${period ? `?period=${period}` : ''}`

async function savePay(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase.rpc('set_employee_pay', {
    p_tenant: tenantId,
    p_user: str(fd, 'user_id'),
    p_base: num(fd, 'base') ?? 0,
    p_type: str(fd, 'type') ?? 'none',
    p_value: num(fd, 'value') ?? 0,
  })
  if (error) flash(back(str(fd, 'period')), 'error', dbError(error))
  flash(back(str(fd, 'period')), 'ok', 'اتحفظ المرتب والعمولة')
}

async function generate(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const period = str(fd, 'period')!
  const { error } = await supabase.rpc('generate_payroll', { p_tenant: tenantId, p_period: `${period}-01` })
  if (error) flash(back(period), 'error', dbError(error))
  flash(back(period), 'ok', 'اتحسب كشف المرتبات. راجع المكافآت والخصومات وبعدين اعتمده')
}

async function updateLine(fd: FormData) {
  'use server'
  const { supabase } = await getContext()
  const { error } = await supabase
    .from('payroll_lines')
    .update({ bonus: num(fd, 'bonus') ?? 0, deduction: num(fd, 'deduction') ?? 0, notes: str(fd, 'notes') })
    .eq('id', Number(str(fd, 'line_id')))
  if (error) flash(back(str(fd, 'period')), 'error', dbError(error))
  flash(back(str(fd, 'period')), 'ok', 'اتحدث السطر')
}

async function approve(fd: FormData) {
  'use server'
  const { supabase } = await getContext()
  const { error } = await supabase.rpc('post_payroll', { p_run: str(fd, 'run_id') })
  if (error) flash(back(str(fd, 'period')), 'error', dbError(error))
  flash(back(str(fd, 'period')), 'ok', 'اتعتمد الكشف، والمستحقات اتسجلت على حسابات الموظفين')
}

async function payOut(fd: FormData) {
  'use server'
  const { supabase, tenantId, allow } = await getContext()
  const period = str(fd, 'period')
  const { data, error } = await supabase
    .from('payments')
    .insert({
      tenant_id: tenantId,
      direction: 'out',
      party_id: str(fd, 'party_id'),
      cash_box_id: str(fd, 'cash_box_id'),
      amount: num(fd, 'amount'),
      against: 'payables',
      notes: `مرتب ${period}`,
    })
    .select('id')
    .single()
  if (error) flash(back(period), 'error', dbError(error))
  if (allow('payments', 'post')) {
    const { error: e2 } = await supabase.rpc('post_payment', { p_id: data.id })
    if (e2) flash(back(period), 'error', dbError(e2))
    flash(back(period), 'ok', 'اتصرف المرتب')
  }
  flash(back(period), 'ok', 'اتبعت طلب صرف المرتب للاعتماد')
}

type Emp = {
  user_id: string
  full_name: string
  role_name_ar: string
  role_name_en: string
  title: string | null
  base_salary: number
  commission_type: string
  commission_value: number
  party_id: string | null
}
type Line = {
  id: number
  user_id: string
  party_id: string
  employee_name: string
  base_salary: number
  sales_count: number
  sales_total: number
  profit_total: number
  commission: number
  bonus: number
  deduction: number
  net: number
  notes: string | null
}

export default async function PayrollPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const lang = await getLang()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('payroll', 'view')) redirect('/dashboard')
  const period = sp.period ?? today().slice(0, 7)

  const [{ data: emps }, { data: run }, { data: history }, boxes] = await Promise.all([
    supabase.rpc('payroll_employees', { p_tenant: tenantId }),
    supabase.from('payroll_runs').select('*').eq('tenant_id', tenantId).eq('period', `${period}-01`).neq('status', 'cancelled').maybeSingle(),
    supabase.from('payroll_runs').select('id, period, status').eq('tenant_id', tenantId).order('period', { ascending: false }).limit(12),
    listBoxes(supabase, tenantId),
  ])
  const { data: linesData } = run
    ? await supabase.from('payroll_lines').select('*').eq('run_id', run.id).order('employee_name')
    : { data: [] }
  const lines = (linesData ?? []) as Line[]
  const partyIds = lines.map((l) => l.party_id)
  const { data: bals } = partyIds.length
    ? await supabase.from('party_balances').select('party_id, net_balance').in('party_id', partyIds)
    : { data: [] }
  const owed = new Map((bals ?? []).map((b) => [b.party_id, -Number(b.net_balance)]))

  const employees = (emps ?? []) as Emp[]
  const totals = lines.reduce(
    (a, l) => ({ base: a.base + Number(l.base_salary), comm: a.comm + Number(l.commission), net: a.net + Number(l.net) }),
    { base: 0, comm: 0, net: 0 },
  )
  const draft = run?.status === 'draft'
  const posted = run?.status === 'posted'

  return (
    <>
      <PageHeader title={t('الرواتب والعمولات')} subtitle={t('المرتب الأساسي لكل موظف وعمولته بتتحسب تلقائيًا من مبيعاته المرحّلة في الشهر')} />
      <Flash sp={sp} />

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <form className="flex items-end gap-2">
          <label className="block">
            <span className="mb-1 block text-sm text-gray-600">{t('الشهر')}</span>
            <input type="month" name="period" defaultValue={period} className={inputCls} />
          </label>
          <button className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm">{t('عرض')}</button>
        </form>
        {allow('payroll', 'create') && !posted && (
          <form action={generate}>
            <input type="hidden" name="period" value={period} />
            <SubmitButton>{run ? t('إعادة حساب الكشف') : t('حساب كشف الشهر')}</SubmitButton>
          </form>
        )}
        {(history ?? []).length > 0 && (
          <div className="flex flex-wrap gap-2 text-sm">
            {(history ?? []).map((h) => (
              <Link key={h.id} href={back(h.period.slice(0, 7))} className="rounded-full border border-gray-200 bg-white px-3 py-1">
                {h.period.slice(0, 7)} {h.status === 'posted' && <NavIcon name="check" className="inline h-3.5 w-3.5 text-green-600" />}
              </Link>
            ))}
          </div>
        )}
      </div>

      {run && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3">
            <Stat label={t('المرتبات الأساسية')} value={fmtMoney(totals.base)} />
            <Stat label={t('العمولات')} value={fmtMoney(totals.comm)} />
            <Stat label={t('صافي المستحق')} value={fmtMoney(totals.net)} hint={posted ? t('معتمد') : t('لسه مسودة')} />
          </div>
          <Card
            title={tf(t, 'كشف {0}', period)}
            className="mb-6"
            actions={<Badge tone={posted ? 'green' : 'amber'}>{posted ? t('معتمد') : t('مسودة')}</Badge>}
          >
            <Table
              head={
                draft && allow('payroll', 'edit')
                  ? [t('الموظف'), t('الأساسي'), t('المبيعات'), t('العمولة'), t('مكافأة · خصم · ملاحظة'), '', t('الصافي'), '']
                  : [t('الموظف'), t('الأساسي'), t('المبيعات'), t('العمولة'), t('مكافأة'), t('خصم'), t('الصافي'), posted ? t('الصرف') : '']
              }
              empty={!lines.length}
            >
              {lines.map((l) => (
                <tr key={l.id} className="align-top">
                  <Td className="font-semibold">{l.employee_name}</Td>
                  <Td>
                    <Money v={l.base_salary} />
                  </Td>
                  <Td>
                    {l.sales_count} {t('عربية')}
                    <div className="text-xs text-gray-500">
                      {t('بـ')} <Money v={l.sales_total} /> {t('· ربح')} <Money v={l.profit_total} />
                    </div>
                  </Td>
                  <Td>
                    <Money v={l.commission} />
                  </Td>
                  {draft && allow('payroll', 'edit') ? (
                    <Td className="whitespace-normal">
                      <form action={updateLine} className="flex flex-wrap items-center gap-1">
                        <input type="hidden" name="line_id" value={l.id} />
                        <input type="hidden" name="period" value={period} />
                        <input name="bonus" type="number" min={0} defaultValue={l.bonus} className={`${inputCls} w-24 py-1`} />
                        <input name="deduction" type="number" min={0} defaultValue={l.deduction} className={`${inputCls} w-24 py-1`} />
                        <input name="notes" defaultValue={l.notes ?? ''} placeholder={t('ملاحظة')} className={`${inputCls} w-32 py-1`} />
                        <SubmitButton variant="secondary" className="px-2 py-1 text-xs">
                          {t('حفظ')}
                        </SubmitButton>
                      </form>
                    </Td>
                  ) : (
                    <>
                      <Td>
                        <Money v={l.bonus} />
                      </Td>
                      <Td>
                        <Money v={l.deduction} />
                        {l.notes && <div className="text-xs text-gray-500">{l.notes}</div>}
                      </Td>
                    </>
                  )}
                  {draft && allow('payroll', 'edit') && <Td />}
                  <Td className="font-semibold">
                    <Money v={l.net} />
                  </Td>
                  <Td>
                    {posted &&
                      ((owed.get(l.party_id) ?? 0) > 0 && allow('payments', 'create') ? (
                        <form action={payOut} className="flex items-center gap-1">
                          <input type="hidden" name="party_id" value={l.party_id} />
                          <input type="hidden" name="period" value={period} />
                          <input type="hidden" name="amount" value={owed.get(l.party_id)} />
                          <div className="w-36">
                            <BoxSelect name="cash_box_id" boxes={boxes} />
                          </div>
                          <SubmitButton variant="secondary" className="px-2 py-1 text-xs">
                            {t('صرف')} {fmtMoney(owed.get(l.party_id))}
                          </SubmitButton>
                        </form>
                      ) : (
                        <Badge tone="green">{t('اتصرف')}</Badge>
                      ))}
                  </Td>
                </tr>
              ))}
            </Table>
            {draft && allow('payroll', 'post') && lines.length > 0 && (
              <form action={approve} className="mt-4">
                <input type="hidden" name="run_id" value={run.id} />
                <input type="hidden" name="period" value={period} />
                <SubmitButton confirm={t('بعد الاعتماد الكشف مش هيتعدل. تكمل؟')}>{t('اعتماد الكشف')}</SubmitButton>
              </form>
            )}
          </Card>
        </>
      )}

      <Card title={t('المرتب الأساسي والعمولة لكل موظف')}>
        <Table
          head={allow('payroll', 'edit') ? [t('الموظف'), t('الدور'), t('الأساسي · نوع العمولة · القيمة')] : [t('الموظف'), t('الدور'), t('الأساسي'), t('نوع العمولة'), t('القيمة')]}
          empty={!employees.length}
        >
          {employees.map((e) => (
            <tr key={e.user_id}>
              <Td className="font-semibold">
                {e.full_name}
                {e.title && <div className="text-xs font-normal text-gray-500">{e.title}</div>}
              </Td>
              <Td>{lang === 'en' ? e.role_name_en : e.role_name_ar}</Td>
              {allow('payroll', 'edit') ? (
                <Td className="whitespace-normal">
                  <form action={savePay} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="user_id" value={e.user_id} />
                    <input type="hidden" name="period" value={period} />
                    <input name="base" type="number" min={0} defaultValue={e.base_salary} className={`${inputCls} w-28`} />
                    <select name="type" defaultValue={e.commission_type} className={`${inputCls} w-48`}>
                      {Object.entries(tm(t, commissionTypeLabel)).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <input name="value" type="number" min={0} step="0.01" defaultValue={e.commission_value} className={`${inputCls} w-24`} />
                    <SubmitButton variant="secondary">{t('حفظ')}</SubmitButton>
                  </form>
                </Td>
              ) : (
                <>
                  <Td>
                    <Money v={e.base_salary} />
                  </Td>
                  <Td>{t(commissionTypeLabel[e.commission_type])}</Td>
                  <Td>{e.commission_value}</Td>
                </>
              )}
            </tr>
          ))}
        </Table>
        <p className="mt-3 text-xs text-gray-500">
          {t('النسبة بتتكتب كرقم، يعني 2 معناها 2%. المبلغ الثابت بيتضرب في عدد العربيات اللي باعها الموظف في الشهر. البيع بيتحسب للموظف اللي سجّله.')}
        </p>
      </Card>
    </>
  )
}
