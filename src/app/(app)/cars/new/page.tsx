import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { listBranches, listParties } from '@/lib/lookups'
import { Card, Field, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { PartySelect } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { Switcher } from '@/components/switcher'
import { today } from '@/lib/format'
import { createCar } from '../actions'
import { NewCarForm } from '@/components/new-car-form'
import Link from 'next/link'

export default async function NewCar({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  const [branches, parties] = await Promise.all([listBranches(supabase, tenantId), listParties(supabase, tenantId)])

  const addParty = (
    <Link href="/parties/new?back=/cars/new" className="text-xs font-semibold text-brand-700">
      {t('+ طرف جديد')}
    </Link>
  )

  return (
    <>
      <PageHeader title={t('عربية جديدة')} />
      <Flash sp={sp} />
      <NewCarForm tenantId={tenantId} action={createCar} canUpload={allow('cars', 'edit')} submit={<SubmitButton>{t('حفظ العربية')}</SubmitButton>}>
        <Card title={t('بيانات العربية')}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t('الماركة')}>
              <input name="make" required placeholder="Toyota" className={inputCls} />
            </Field>
            <Field label={t('الموديل')}>
              <input name="model" required placeholder="Corolla" className={inputCls} />
            </Field>
            <Field label={t('الفئة')}>
              <input name="trim" className={inputCls} />
            </Field>
            <Field label={t('سنة الصنع')}>
              <input name="model_year" type="number" min={1950} max={2100} className={inputCls} />
            </Field>
            <Field label={t('الحالة')}>
              <select name="condition" className={inputCls} defaultValue="used">
                <option value="used">{t('مستعملة')}</option>
                <option value="new">{t('جديدة')}</option>
              </select>
            </Field>
            <Field label={t('اللون')}>
              <input name="color" className={inputCls} />
            </Field>
            <Field label={t('رقم الشاسيه')}>
              <input name="vin" required dir="ltr" className={`${inputCls} font-mono uppercase`} />
            </Field>
            <Field label={t('رقم الموتور')}>
              <input name="engine_no" dir="ltr" className={inputCls} />
            </Field>
            <Field label={t('رقم اللوحة')}>
              <input name="plate_no" className={inputCls} />
            </Field>
            <Field label={t('الكيلومترات')}>
              <input name="mileage_km" type="number" min={0} className={inputCls} />
            </Field>
            <Field label={t('الضمان لحد')}>
              <input name="warranty_until" type="date" className={inputCls} />
            </Field>
            <Field label={t('الفرع')}>
              <select name="branch_id" required className={inputCls}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('السعر المطلوب')}>
              <input name="asking_price" type="number" min={0} step="0.01" className={inputCls} />
            </Field>
            <Field label={t('أقل سعر')} hint={t('للبائعين، مش للعميل')}>
              <input name="min_price" type="number" min={0} step="0.01" className={inputCls} />
            </Field>
          </div>
          <div className="mt-4">
            <Field label={t('ملاحظات')}>
              <textarea name="notes" rows={2} className={inputCls} />
            </Field>
          </div>
        </Card>

        <Card title={t('الملكية')} actions={addParty}>
          <Switcher
            name="ownership"
            defaultValue={sp.ownership === 'consignment' ? 'consignment' : 'owned'}
            options={[
              {
                value: 'owned',
                label: t('ملك المعرض'),
                content: (
                  <div>
                    <p className="mb-3 text-sm text-gray-500">
                      {t('سجل الشراء دلوقتي أو بعدين من صفحة العربية. العربية بتبقى متاحة لما الشراء يترحّل.')}
                    </p>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Field label={t('اشتريناها من')}>
                        <PartySelect name="seller_party_id" parties={parties} required={false} defaultValue={sp.party} />
                      </Field>
                      <Field label={t('سعر الشراء')}>
                        <input name="purchase_price" type="number" min={0} step="0.01" className={inputCls} />
                      </Field>
                      <Field label={t('تاريخ الشراء')}>
                        <input name="purchase_date" type="date" defaultValue={today()} className={inputCls} />
                      </Field>
                    </div>
                  </div>
                ),
              },
              {
                value: 'consignment',
                label: t('أمانة'),
                content: (
                  <div>
                    <p className="mb-3 text-sm text-gray-500">
                      {t('العربية مش أصل للمعرض. لما تتباع، المبلغ المتفق عليه بيتسجل مستحق لصاحبها والفرق ربح للمعرض.')}
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={t('صاحب العربية')}>
                        <PartySelect name="owner_party_id" parties={parties} defaultValue={sp.party} />
                      </Field>
                      <Field label={t('المبلغ المتفق يتدفع له عند البيع')}>
                        <input name="consignment_net_price" type="number" min={0} step="0.01" required className={inputCls} />
                      </Field>
                    </div>
                  </div>
                ),
              },
            ]}
          />
        </Card>

      </NewCarForm>
    </>
  )
}
