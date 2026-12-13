import Link from 'next/link'
import { can, getContext } from '@/lib/context'
import { listBoxes, listParties } from '@/lib/lookups'
import { Card, Field, Flash, Money, PageHeader, inputCls, type SP } from '@/components/ui'
import { BoxSelect, PartySelect } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { Switcher } from '@/components/switcher'
import { methodLabel } from '@/lib/labels'
import { today } from '@/lib/format'
import { createSale } from '../actions'

export default async function NewSale({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  const { supabase, tenantId, role } = await getContext()
  const [{ data: cars }, parties, financiers, brokers, boxes] = await Promise.all([
    supabase
      .from('cars')
      .select('id, make, model, model_year, vin, asking_price, min_price, ownership, consignment_net_price')
      .eq('tenant_id', tenantId)
      .in('status', ['available', 'reserved', 'in_maintenance'])
      .order('make'),
    listParties(supabase, tenantId),
    listParties(supabase, tenantId, 'is_financier'),
    listParties(supabase, tenantId, 'is_broker'),
    listBoxes(supabase, tenantId),
  ])
  const selected = (cars ?? []).find((c) => c.id === sp.car)
  const { data: res } = sp.car
    ? await supabase.from('reservations').select('party_id').eq('car_id', sp.car).eq('status', 'active').maybeSingle()
    : { data: null }

  return (
    <>
      <PageHeader title="بيع عربية" />
      <Flash sp={sp} />
      <form action={createSale} className="max-w-4xl space-y-6">
        <Card
          title="العربية والعميل"
          actions={
            <Link href={`/parties/new?back=/sales/new?car=${sp.car ?? ''}`} className="text-xs font-semibold text-brand-700">
              + عميل جديد
            </Link>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="العربية">
              <select name="car_id" required defaultValue={sp.car ?? ''} className={inputCls}>
                <option value="">اختار العربية</option>
                {(cars ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.make} {c.model} {c.model_year ?? ''} — {c.vin}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="العميل">
              <PartySelect name="customer_party_id" parties={parties} defaultValue={sp.party ?? res?.party_id} />
            </Field>
            <Field label="سعر البيع">
              <input
                name="sale_price"
                type="number"
                min={0}
                step="0.01"
                required
                defaultValue={selected?.asking_price ?? ''}
                className={inputCls}
              />
            </Field>
            <Field label="تاريخ البيع">
              <input name="sale_date" type="date" defaultValue={today()} className={inputCls} />
            </Field>
          </div>
          {selected && (
            <p className="mt-3 text-sm text-gray-500">
              {selected.min_price && (
                <>
                  أقل سعر: <Money v={selected.min_price} />.{' '}
                </>
              )}
              {selected.ownership === 'consignment' && (
                <>
                  عربية أمانة، مستحق صاحبها <Money v={selected.consignment_net_price} />.
                </>
              )}
              {res && ' العربية محجوزة، والعربون هيتخصم تلقائيًا من حساب العميل.'}
            </p>
          )}
        </Card>

        <Card title="طريقة البيع">
          <Switcher
            name="sale_type"
            defaultValue="cash"
            options={[
              { value: 'cash', label: 'كاش', content: <p className="text-sm text-gray-500">العميل بيدفع السعر كله.</p> },
              {
                value: 'financed',
                label: 'تمويل بنك أو تطبيق',
                content: (
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="جهة التمويل">
                      <PartySelect name="financier_party_id" parties={financiers} placeholder="اختار الجهة" />
                    </Field>
                    <Field label="المبلغ الممول" hint="بيبقى مديونية على الجهة لحد ما تصرفه">
                      <input name="financed_amount" type="number" min={0} step="0.01" required className={inputCls} />
                    </Field>
                    <Field label="عمولة الجهة للمعرض">
                      <input name="financier_commission" type="number" min={0} step="0.01" className={inputCls} />
                    </Field>
                    {!financiers.length && (
                      <p className="text-sm text-amber-700 sm:col-span-3">
                        مفيش جهات تمويل متسجلة.{' '}
                        <Link href={`/parties/new?as=is_financier&back=/sales/new?car=${sp.car ?? ''}`} className="font-semibold underline">
                          ضيف جهة تمويل
                        </Link>
                      </p>
                    )}
                  </div>
                ),
              },
              {
                value: 'deferred',
                label: 'آجل',
                content: <p className="text-sm text-gray-500">المبلغ بيفضل مديونية على العميل، وتحصّله على دفعات من شاشة المقبوضات.</p>,
              },
            ]}
          />
        </Card>

        <Card title="التحصيل دلوقتي والسمسار">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="المبلغ المحصل دلوقتي" hint="المقدم أو المبلغ كله">
              <input name="down_payment" type="number" min={0} step="0.01" className={inputCls} />
            </Field>
            <Field label="في خزنة">
              <BoxSelect name="cash_box_id" boxes={boxes} />
            </Field>
            <Field label="طريقة الدفع">
              <select name="method" className={inputCls}>
                {Object.entries(methodLabel).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="السمسار">
              <PartySelect name="broker_party_id" parties={brokers} required={false} placeholder="من غير سمسار" />
            </Field>
            <Field label="عمولة السمسار">
              <input name="broker_commission" type="number" min={0} step="0.01" className={inputCls} />
            </Field>
          </div>
          <div className="mt-4">
            <Field label="ملاحظات">
              <textarea name="notes" rows={2} className={inputCls} />
            </Field>
          </div>
        </Card>

        <div className="flex flex-wrap items-center gap-4">
          {can.post(role) ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="post_now" defaultChecked /> ترحيل البيع فورًا
            </label>
          ) : (
            <span className="text-sm text-gray-500">البيع هيتسجل مسودة، والمحاسب هيرحّله.</span>
          )}
          <SubmitButton>تسجيل البيع</SubmitButton>
        </div>
      </form>
    </>
  )
}
