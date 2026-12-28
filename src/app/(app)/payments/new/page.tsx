import { getT, tm } from '@/lib/i18n'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { listBoxes, listParties } from '@/lib/lookups'
import { Card, Field, Flash, Money, PageHeader, inputCls, type SP } from '@/components/ui'
import { BoxSelect, PartySelect } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { methodLabel } from '@/lib/labels'
import { today } from '@/lib/format'
import { createPayment } from '../actions'

export default async function NewPayment({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  const dir = sp.direction === 'out' ? 'out' : 'in'
  const [parties, boxes, { data: expAccounts }] = await Promise.all([
    listParties(supabase, tenantId),
    listBoxes(supabase, tenantId),
    supabase.from('accounts').select('id, name').eq('tenant_id', tenantId).in('system_key', ['rent', 'utilities', 'marketing', 'salaries', 'general_expenses']).order('code'),
  ])
  const isExpense = dir === 'out' && sp.kind === 'expense'
  const { data: bal } = sp.party
    ? await supabase.from('party_balances').select('*').eq('party_id', sp.party).single()
    : { data: null }
  const suggested = bal ? Math.abs(Number(bal.net_balance)) : undefined

  return (
    <>
      <PageHeader
        title={dir === 'in' ? t('قبض فلوس') : isExpense ? t('طلب صرف مصروف عام') : t('صرف فلوس لطرف')}
        actions={
          dir === 'out' && (
            <Link href={isExpense ? '/payments/new?direction=out' : '/payments/new?direction=out&kind=expense'} className="text-sm font-semibold text-brand-700">
              {isExpense ? t('صرف لطرف بدل كده') : t('مصروف عام (إيجار، كهرباء، إعلانات…) بدل كده')}
            </Link>
          )
        }
      />
      <Flash sp={sp} />
      <Card className="max-w-3xl">
        <form action={createPayment} className="space-y-4">
          <input type="hidden" name="direction" value={dir} />
          {sp.sale && <input type="hidden" name="sale_id" value={sp.sale} />}
          {sp.sale && <input type="hidden" name="return_to" value={`/sales/${sp.sale}`} />}
          <div className="grid gap-4 sm:grid-cols-2">
            {isExpense ? (
              <Field label={t('بند المصروف')}>
                <select name="expense_account_id" required className={inputCls}>
                  {(expAccounts ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <Field label={dir === 'in' ? t('استلمنا من') : t('دفعنا لـ')}>
                <PartySelect name="party_id" parties={parties} defaultValue={sp.party} />
              </Field>
            )}
            <Field label={t('المبلغ')}>
              <input name="amount" type="number" min={0} step="0.01" required defaultValue={Number(sp.amount) > 0 ? sp.amount : suggested || ''} className={inputCls} />
            </Field>
            <Field label={dir === 'in' ? t('في خزنة') : t('من خزنة')}>
              <BoxSelect name="cash_box_id" boxes={boxes} />
            </Field>
            <Field label={t('الطريقة')}>
              <select name="method" className={inputCls}>
                {Object.entries(tm(t, methodLabel)).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('التاريخ')}>
              <input name="payment_date" type="date" defaultValue={today()} className={inputCls} />
            </Field>
            <Field label={t('رقم التحويل أو الإيصال')}>
              <input name="reference" dir="ltr" className={inputCls} />
            </Field>
          </div>
          {isExpense ? (
            <input type="hidden" name="against" value="expense" />
          ) : (
          <Field
            label={t('على حساب')}
            hint={
              dir === 'in'
                ? t('عادةً تحصيل مديونية الطرف لينا. اختار التاني لو بتسترد فلوس دفعناها له زيادة.')
                : t('عادةً سداد مديونيتنا للطرف. اختار التاني لو بترد للعميل عربون أو مبلغ زيادة.')
            }
          >
            <select name="against" defaultValue={dir === 'in' ? 'receivables' : 'payables'} className={inputCls}>
              <option value="receivables">{dir === 'in' ? t('تحصيل مديونية الطرف لينا') : t('رد مبلغ للطرف (عربون أو زيادة)')}</option>
              <option value="payables">{dir === 'in' ? t('استرداد من الطرف') : t('سداد مديونيتنا للطرف')}</option>
            </select>
          </Field>
          )}
          <Field label={t('البيان')}>
            <input name="notes" className={inputCls} />
          </Field>
          {bal && (
            <p className="text-sm text-gray-600">
              {t('رصيد')} {bal.name} {t('الحالي:')} <Money v={bal.net_balance} className="font-semibold" />{' '}
              {Number(bal.net_balance) > 0 ? t('(مديون لينا)') : Number(bal.net_balance) < 0 ? t('(لينا عليه نسدد)') : ''}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-4">
            {allow('payments', 'post') ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="post_now" defaultChecked /> {t('ترحيل فورًا')}
              </label>
            ) : (
              <span className="text-sm text-gray-500">
                {dir === 'in' ? t('المبلغ هيستنى تأكيد الاستلام من المدير أو المحاسب.') : t('الطلب هيستنى اعتماد المدير أو المحاسب قبل الصرف.')}
              </span>
            )}
            <SubmitButton>{allow('payments', 'post') ? t('حفظ') : dir === 'in' ? t('تسجيل التحصيل') : t('إرسال طلب الصرف')}</SubmitButton>
          </div>
        </form>
      </Card>
    </>
  )
}
