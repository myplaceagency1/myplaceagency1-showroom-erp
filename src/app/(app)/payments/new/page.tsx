import { can, getContext } from '@/lib/context'
import { listBoxes, listParties } from '@/lib/lookups'
import { Card, Field, Flash, Money, PageHeader, inputCls, type SP } from '@/components/ui'
import { BoxSelect, PartySelect } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { methodLabel } from '@/lib/labels'
import { today } from '@/lib/format'
import { createPayment } from '../actions'

export default async function NewPayment({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  const { supabase, tenantId, role } = await getContext()
  const dir = sp.direction === 'out' ? 'out' : 'in'
  const [parties, boxes] = await Promise.all([listParties(supabase, tenantId), listBoxes(supabase, tenantId)])
  const { data: bal } = sp.party
    ? await supabase.from('party_balances').select('*').eq('party_id', sp.party).single()
    : { data: null }
  const suggested = bal ? Math.abs(Number(bal.net_balance)) : undefined

  return (
    <>
      <PageHeader title={dir === 'in' ? 'قبض فلوس' : 'صرف فلوس'} />
      <Flash sp={sp} />
      <Card className="max-w-3xl">
        <form action={createPayment} className="space-y-4">
          <input type="hidden" name="direction" value={dir} />
          {sp.sale && <input type="hidden" name="sale_id" value={sp.sale} />}
          {sp.sale && <input type="hidden" name="return_to" value={`/sales/${sp.sale}`} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={dir === 'in' ? 'استلمنا من' : 'دفعنا لـ'}>
              <PartySelect name="party_id" parties={parties} defaultValue={sp.party} />
            </Field>
            <Field label="المبلغ">
              <input name="amount" type="number" min={0} step="0.01" required defaultValue={suggested || ''} className={inputCls} />
            </Field>
            <Field label={dir === 'in' ? 'في خزنة' : 'من خزنة'}>
              <BoxSelect name="cash_box_id" boxes={boxes} />
            </Field>
            <Field label="الطريقة">
              <select name="method" className={inputCls}>
                {Object.entries(methodLabel).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="التاريخ">
              <input name="payment_date" type="date" defaultValue={today()} className={inputCls} />
            </Field>
            <Field label="رقم التحويل أو الإيصال">
              <input name="reference" dir="ltr" className={inputCls} />
            </Field>
          </div>
          <Field
            label="على حساب"
            hint={
              dir === 'in'
                ? 'عادةً تحصيل مديونية الطرف لينا. اختار التاني لو بتسترد فلوس دفعناها له زيادة.'
                : 'عادةً سداد مديونيتنا للطرف. اختار التاني لو بترد للعميل عربون أو مبلغ زيادة.'
            }
          >
            <select name="against" defaultValue={dir === 'in' ? 'receivables' : 'payables'} className={inputCls}>
              <option value="receivables">{dir === 'in' ? 'تحصيل مديونية الطرف لينا' : 'رد مبلغ للطرف (عربون أو زيادة)'}</option>
              <option value="payables">{dir === 'in' ? 'استرداد من الطرف' : 'سداد مديونيتنا للطرف'}</option>
            </select>
          </Field>
          <Field label="البيان">
            <input name="notes" className={inputCls} />
          </Field>
          {bal && (
            <p className="text-sm text-gray-600">
              رصيد {bal.name} الحالي: <Money v={bal.net_balance} className="font-semibold" />{' '}
              {Number(bal.net_balance) > 0 ? '(مديون لينا)' : Number(bal.net_balance) < 0 ? '(لينا عليه نسدد)' : ''}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-4">
            {can.post(role) ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="post_now" defaultChecked /> ترحيل فورًا
              </label>
            ) : (
              <span className="text-sm text-gray-500">هتتسجل مسودة للمحاسب.</span>
            )}
            <SubmitButton>حفظ</SubmitButton>
          </div>
        </form>
      </Card>
    </>
  )
}
