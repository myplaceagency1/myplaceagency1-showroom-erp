import { getT, tm } from '@/lib/i18n'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { listBoxes, listParties } from '@/lib/lookups'
import { Card, Field, Flash, Money, PageHeader, inputCls, type SP } from '@/components/ui'
import { BoxSelect, FinancierSelect, PartySelect } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { Switcher } from '@/components/switcher'
import { InstallmentForm } from '@/components/installment-form'
import { todayLocal } from '@/lib/tz'
import { methodLabel } from '@/lib/labels'
import { today } from '@/lib/format'
import { createSale } from '../actions'

export default async function NewSale({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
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
  const canAddParty = allow('parties', 'create')
  const selected = (cars ?? []).find((c) => c.id === sp.car)
  const { data: res } = sp.car
    ? await supabase.from('reservations').select('party_id').eq('car_id', sp.car).eq('status', 'active').maybeSingle()
    : { data: null }

  return (
    <>
      <PageHeader title={t('بيع عربية')} />
      <Flash sp={sp} />
      <form action={createSale} className="max-w-4xl space-y-6">
        <Card
          title={t('العربية والعميل')}
          actions={
            <Link href={`/parties/new?back=/sales/new?car=${sp.car ?? ''}`} className="text-xs font-semibold text-brand-700">
              {t('+ عميل جديد')}
            </Link>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('العربية')}>
              <select name="car_id" required defaultValue={sp.car ?? ''} className={inputCls}>
                <option value="">{t('اختار العربية')}</option>
                {(cars ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.make} {c.model} {c.model_year ?? ''} — {c.vin}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('العميل')}>
              <PartySelect name="customer_party_id" parties={parties} defaultValue={sp.party ?? res?.party_id} />
            </Field>
            <Field label={t('سعر البيع')}>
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
            <Field label={t('تاريخ البيع')}>
              <input name="sale_date" type="date" defaultValue={today()} className={inputCls} />
            </Field>
          </div>
          {selected && (
            <p className="mt-3 text-sm text-gray-500">
              {selected.min_price && (
                <>
                  {t('أقل سعر:')} <Money v={selected.min_price} />.{' '}
                </>
              )}
              {selected.ownership === 'consignment' && (
                <>
                  {t('عربية أمانة، مستحق صاحبها')} <Money v={selected.consignment_net_price} />.
                </>
              )}
              {res && t(' العربية محجوزة، والعربون هيتخصم تلقائيًا من حساب العميل.')}
            </p>
          )}
        </Card>

        <Card title={t('طريقة البيع')}>
          <Switcher
            name="sale_type"
            defaultValue={sp.type === 'installment' ? 'installment' : sp.financier ? 'financed' : 'cash'}
            options={[
              { value: 'cash', label: t('كاش'), content: <p className="text-sm text-gray-500">{t('العميل بيدفع السعر كله.')}</p> },
              {
                value: 'financed',
                label: t('تمويل بنك أو تطبيق'),
                content: (
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label={t('جهة التمويل')}>
                      <FinancierSelect name="financier_party_id" financiers={financiers} withDirectory={canAddParty} defaultValue={sp.financier} />
                    </Field>
                    <Field label={t('المبلغ الممول')} hint={t('بيبقى مديونية على الجهة لحد ما تصرفه')}>
                      <input name="financed_amount" type="number" min={0} step="0.01" required className={inputCls} />
                    </Field>
                    <Field label={t('عمولة الجهة للمعرض')}>
                      <input name="financier_commission" type="number" min={0} step="0.01" className={inputCls} />
                    </Field>
                    {canAddParty ? (
                      <p className="text-sm text-gray-500 sm:col-span-3">
                        {t('الجهة اللي تختارها من القايمة بتتسجل عندك لوحدها مع البيع.')}{' '}
                        <Link href={`/parties/new?as=is_financier&back=/sales/new?car=${sp.car ?? ''}`} className="font-semibold text-brand-700 underline">
                          {t('جهة مش في القايمة')}
                        </Link>
                      </p>
                    ) : (
                      !financiers.length && <p className="text-sm text-amber-700 sm:col-span-3">{t('مفيش جهات تمويل متسجلة. اطلب من المدير أو المحاسب يضيفها.')}</p>
                    )}
                  </div>
                ),
              },
              { value: 'installment', label: t('تقسيط من المعرض'), content: <InstallmentForm today={todayLocal()} /> },
              {
                value: 'deferred',
                label: t('آجل'),
                content: <p className="text-sm text-gray-500">{t('المبلغ بيفضل مديونية على العميل، وتحصّله على دفعات من شاشة المقبوضات.')}</p>,
              },
            ]}
          />
        </Card>

        <Card title={t('البدل (لو العميل بيدّي عربيته)')}>
          <p className="mb-4 text-sm text-gray-500">{t('سيبها فاضية لو مفيش بدل. القيمة بتتخصم من المطلوب من العميل، والعربية بتدخل المخزون وقت ترحيل البيع.')}</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t('الماركة')}><input name="ti_make" maxLength={80} className={inputCls} /></Field>
            <Field label={t('الموديل')}><input name="ti_model" maxLength={80} className={inputCls} /></Field>
            <Field label={t('سنة الصنع')}><input name="ti_year" type="number" min={1950} max={2100} className={inputCls} /></Field>
            <Field label={t('رقم الشاسيه')}><input name="ti_vin" maxLength={30} dir="ltr" className={inputCls} /></Field>
            <Field label={t('رقم اللوحة')}><input name="ti_plate" className={inputCls} /></Field>
            <Field label={t('اللون')}><input name="ti_color" className={inputCls} /></Field>
            <Field label={t('الكيلومترات')}><input name="ti_mileage" type="number" min={0} className={inputCls} /></Field>
            <Field label={t('قيمة البدل')}><input name="ti_value" type="number" min={0} step="0.01" className={inputCls} /></Field>
          </div>
        </Card>

        <Card title={t('التحصيل دلوقتي والسمسار')}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t('المبلغ المحصل دلوقتي')} hint={t('المقدم أو المبلغ كله، ومن غير العربون لو اتقبض قبل كده')}>
              <input name="down_payment" type="number" min={0} step="0.01" className={inputCls} />
            </Field>
            <Field label={t('في خزنة')}>
              <BoxSelect name="cash_box_id" boxes={boxes} />
            </Field>
            <Field label={t('طريقة الدفع')}>
              <select name="method" className={inputCls}>
                {Object.entries(tm(t, methodLabel)).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('السمسار')}>
              <PartySelect name="broker_party_id" parties={brokers} required={false} placeholder={t('من غير سمسار')} />
            </Field>
            <Field label={t('عمولة السمسار')}>
              <input name="broker_commission" type="number" min={0} step="0.01" className={inputCls} />
            </Field>
          </div>
          <div className="mt-4">
            <Field label={t('ملاحظات')}>
              <textarea name="notes" rows={2} className={inputCls} />
            </Field>
          </div>
        </Card>

        <div className="flex flex-wrap items-center gap-4">
          {allow('sales', 'post') ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="post_now" defaultChecked /> {t('ترحيل البيع فورًا')}
            </label>
          ) : (
            <span className="text-sm text-gray-500">{t('البيع هيتسجل مسودة، والمحاسب هيرحّله.')}</span>
          )}
          <SubmitButton>{t('تسجيل البيع')}</SubmitButton>
        </div>
      </form>
    </>
  )
}
