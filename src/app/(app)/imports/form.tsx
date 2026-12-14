import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Field, inputCls } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { listParties } from '@/lib/lookups'

type D = Record<string, string | number | null | undefined>

export async function ImportOrderForm({ action, d, submit }: { action: (fd: FormData) => Promise<void>; d: D; submit: string }) {
  const t = await getT()
  const { supabase, tenantId } = await getContext()
  const [customers, suppliers] = await Promise.all([listParties(supabase, tenantId, 'is_customer'), listParties(supabase, tenantId, 'is_supplier')])
  const v = (k: string) => (d[k] ?? '') as string | number
  const money = (k: string, label: string, hint?: string) => (
    <Field label={t(label)} hint={hint && t(hint)}>
      <input name={k} type="number" step="0.01" min={0} defaultValue={v(k)} className={inputCls} />
    </Field>
  )
  return (
    <form action={action} className="space-y-6">
      {d.id && <input type="hidden" name="id" value={d.id} />}
      {d.lead_id && <input type="hidden" name="lead_id" value={d.lead_id} />}
      <section>
        <h3 className="mb-3 font-semibold">{t('العربية المطلوبة')}</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('الماركة')}>
            <input name="make" required defaultValue={v('make')} className={inputCls} />
          </Field>
          <Field label={t('الموديل')}>
            <input name="model" required defaultValue={v('model')} className={inputCls} />
          </Field>
          <Field label={t('الفئة')}>
            <input name="trim" defaultValue={v('trim')} className={inputCls} />
          </Field>
          <Field label={t('سنة الصنع')}>
            <input name="model_year" type="number" min={1990} max={2100} defaultValue={v('model_year')} className={inputCls} />
          </Field>
          <Field label={t('اللون')}>
            <input name="color" defaultValue={v('color')} className={inputCls} />
          </Field>
          <Field label={t('بلد المنشأ / الاستيراد')}>
            <input name="origin_country" defaultValue={v('origin_country')} placeholder={t('مثلًا: الإمارات، ألمانيا، الصين')} className={inputCls} />
          </Field>
        </div>
        <Field label={t('المواصفات المطلوبة')}>
          <textarea name="specs" rows={2} defaultValue={v('specs')} className={inputCls} />
        </Field>
      </section>
      <section>
        <h3 className="mb-3 font-semibold">{t('العميل والمورد')}</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('العميل')}>
            <select name="customer_party_id" defaultValue={v('customer_party_id')} className={inputCls}>
              <option value="">—</option>
              {customers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('المورد / الشاحن')}>
            <select name="supplier_party_id" defaultValue={v('supplier_party_id')} className={inputCls}>
              <option value="">—</option>
              {suppliers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('ميعاد الوصول المتوقع')}>
            <input name="expected_arrival" type="date" defaultValue={v('expected_arrival')} className={inputCls} />
          </Field>
          {money('sale_price', 'السعر المتفق عليه مع العميل')}
          {money('deposit_agreed', 'العربون المتفق عليه', 'العربون نفسه بيتسجل بسند قبض')}
          <Field label={t('رقم البوليصة / الشحنة')}>
            <input name="shipment_ref" defaultValue={v('shipment_ref')} dir="ltr" className={inputCls} />
          </Field>
        </div>
      </section>
      <section>
        <h3 className="mb-3 font-semibold">{t('التكلفة المتوقعة')}</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('العملة')}>
            <select name="currency" defaultValue={v('currency') || 'USD'} className={inputCls}>
              {['USD', 'EUR', 'AED', 'SAR', 'CNY', 'EGP'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          {money('purchase_price_fc', 'سعر الشراء بالعملة دي')}
          <Field label={t('سعر الصرف')}>
            <input name="fx_rate" type="number" step="0.0001" min={0} defaultValue={v('fx_rate')} className={inputCls} />
          </Field>
          {money('shipping_cost', 'الشحن (ج.م)')}
          {money('customs_cost', 'الجمارك والضرايب (ج.م)')}
          {money('clearance_cost', 'التخليص (ج.م)')}
          {money('other_costs', 'مصاريف تانية (ج.م)')}
        </div>
      </section>
      <Field label={t('ملاحظات')}>
        <textarea name="notes" rows={2} defaultValue={v('notes')} className={inputCls} />
      </Field>
      <SubmitButton>{t(submit)}</SubmitButton>
    </form>
  )
}
