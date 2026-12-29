import Link from 'next/link'
import { getT, tf } from '@/lib/i18n'
import { Badge, Card, Field, Money, Table, Td, inputCls } from '@/components/ui'
import { InstitutionList } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { intervals, plusMonths, rowState, type InstallmentRow } from '@/lib/installments'
import { fmtDate } from '@/lib/format'
import { todayLocal } from '@/lib/tz'
import { installmentCheque, rescheduleInstallments } from '@/app/(app)/installments/actions'

type Plan = { method: string; annual_rate: number | null; markup: number; guarantor_name: string | null; guarantor_phone: string | null; guarantor_national_id: string | null; guarantor_address: string | null }
type Change = { id: string; delta: number; reason: string; created_at: string }

/** جدول أقساط البيع: المتابعة والتحصيل والشيكات وإعادة الجدولة */
export async function InstallmentsCard({ plan, rows, changes, posted, canCollect, canPost }: { plan: Plan; rows: InstallmentRow[]; changes: Change[]; posted: boolean; canCollect: boolean; canPost: boolean }) {
  const t = await getT()
  const today = todayLocal()
  const left = rows.reduce((a, r) => a + Number(r.remaining), 0)
  const sale = rows[0]?.sale_id
  return (
    <Card title={t('جدول الأقساط')} className="mt-6">
      <div className="mb-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <span>{t('زيادة التقسيط')}: <Money v={plan.markup} className="font-semibold" />{plan.method === 'flat' && ` (${plan.annual_rate}% ${t('سنويًا')})`}</span>
        <span>{t('المتبقي')}: <Money v={left} className="font-semibold" /></span>
        {plan.guarantor_name && (
          <span>{t('الضامن')}: {plan.guarantor_name}{plan.guarantor_phone && <> · <a href={`tel:${plan.guarantor_phone}`} dir="ltr">{plan.guarantor_phone}</a></>}</span>
        )}
      </div>
      <Table head={[t('القسط'), t('الاستحقاق'), t('المبلغ'), t('المدفوع'), t('المتبقي'), t('الحالة'), '']} empty={!rows.length}>
        {rows.map((r) => {
          const st = rowState(r, today)
          return (
            <tr key={r.installment_id}>
              <Td>{r.seq === 0 ? t('المقدم') : r.seq}</Td>
              <Td>{fmtDate(r.due_date)}</Td>
              <Td><Money v={r.amount} /></Td>
              <Td><Money v={r.paid} /></Td>
              <Td><Money v={r.remaining} /></Td>
              <Td>
                {posted && <Badge tone={st.tone}>{t(st.label)}</Badge>}
                {r.cheque && <div className="text-xs text-gray-500">{t('شيك')} <span dir="ltr">{r.cheque}</span></div>}
              </Td>
              <Td>
                {posted && Number(r.remaining) > 0 && (
                  <div className="flex items-start gap-3 text-xs print:hidden">
                    {canCollect && <Link href={`/payments/new?direction=in&party=${r.customer_id}&sale=${r.sale_id}&amount=${r.remaining}`} className="font-semibold text-brand-700">{t('تحصيل')}</Link>}
                    {canPost && !r.cheque && (
                      <details>
                        <summary className="cursor-pointer text-brand-700">{t('شيك')}</summary>
                        <form action={installmentCheque} className="mt-2 w-56 space-y-2">
                          <input type="hidden" name="sale_id" value={r.sale_id} />
                          <input type="hidden" name="installment_id" value={r.installment_id} />
                          <input name="cheque_no" required dir="ltr" aria-label={t('رقم الشيك')} placeholder={t('رقم الشيك')} className={inputCls} />
                          <input name="bank_name" list="banks" autoComplete="off" aria-label={t('البنك')} placeholder={t('البنك')} className={inputCls} />
                          <input name="amount" type="number" step="0.01" min={0.01} required defaultValue={Number(r.remaining)} aria-label={t('المبلغ')} className={inputCls} />
                          <input name="due_date" type="date" required defaultValue={r.due_date} aria-label={t('تاريخ الاستحقاق')} className={inputCls} />
                          <SubmitButton>{t('تسجيل الشيك')}</SubmitButton>
                        </form>
                      </details>
                    )}
                  </div>
                )}
              </Td>
            </tr>
          )
        })}
      </Table>
      <InstitutionList id="banks" />
      <p className="mt-3 text-xs text-gray-500">{t('أي مبلغ مرحّل بيتخصم من أقدم قسط. الشيك بيتحسب مدفوع لما يتحصّل.')}</p>

      {posted && canPost && left > 0 && (
        <div className="mt-5 grid gap-6 border-t border-gray-100 pt-5 lg:grid-cols-2 print:hidden">
          <details>
            <summary className="cursor-pointer text-sm font-semibold">{t('إعادة جدولة المتبقي')}</summary>
            <form action={rescheduleInstallments} className="mt-3 grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="sale_id" value={sale} />
              <input type="hidden" name="mode" value="reschedule" />
              <Field label={t('عدد الأقساط')}><input name="count" type="number" min={1} max={120} required className={inputCls} /></Field>
              <Field label={t('المدة بين الأقساط')}>
                <select name="interval" className={inputCls}>{Object.entries(intervals).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select>
              </Field>
              <Field label={t('ميعاد أول قسط')}><input name="first" type="date" required defaultValue={plusMonths(today, 1)} className={inputCls} /></Field>
              <Field label={t('زيادة على المتبقي (اختياري)')}><input name="delta" type="number" min={0} step="0.01" className={inputCls} /></Field>
              <div className="sm:col-span-2"><Field label={t('السبب')}><input name="reason" required maxLength={500} className={inputCls} /></Field></div>
              <div><SubmitButton variant="secondary" confirm={t('الأقساط اللي لسه ما اتدفعتش هتتبدل بجدول جديد. تكمل؟')}>{t('حفظ الجدول الجديد')}</SubmitButton></div>
            </form>
          </details>
          <details>
            <summary className="cursor-pointer text-sm font-semibold">{t('سداد مبكر بخصم')}</summary>
            <form action={rescheduleInstallments} className="mt-3 grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="sale_id" value={sale} />
              <input type="hidden" name="mode" value="early" />
              <Field label={t('مبلغ الخصم')} hint={t('من زيادة التقسيط اللي لسه ما اتحصلتش')}><input name="delta" type="number" min={0} step="0.01" required className={inputCls} /></Field>
              <Field label={t('السبب')}><input name="reason" required maxLength={500} className={inputCls} /></Field>
              <div className="sm:col-span-2"><SubmitButton variant="secondary" confirm={t('المتبقي بعد الخصم هيبقى قسط واحد مستحق النهارده. تكمل؟')}>{t('تسجيل الخصم')}</SubmitButton></div>
            </form>
          </details>
        </div>
      )}
      {changes.length > 0 && (
        <ul className="mt-5 space-y-1 border-t border-gray-100 pt-4 text-sm text-gray-600">
          {changes.map((c) => (
            <li key={c.id}>{fmtDate(c.created_at)} · {t(Number(c.delta) < 0 ? 'سداد مبكر بخصم' : 'إعادة جدولة المتبقي')}{Number(c.delta) !== 0 && tf(t, ' ({0})', Math.abs(Number(c.delta)).toLocaleString('en-US'))} · {c.reason}</li>
          ))}
        </ul>
      )}
    </Card>
  )
}
