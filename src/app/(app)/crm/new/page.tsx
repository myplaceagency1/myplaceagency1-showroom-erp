import { getT, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Field, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { leadSourceLabel } from '@/lib/labels'
import { createLead } from '../actions'

export default async function NewLead({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId } = await getContext()
  const { data: cars } = await supabase
    .from('cars')
    .select('id, make, model, model_year')
    .eq('tenant_id', tenantId)
    .in('status', ['available', 'reserved', 'in_maintenance'])
    .order('make')
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10)

  return (
    <>
      <PageHeader title={t('عميل محتمل جديد')} />
      <Flash sp={sp} />
      <Card className="max-w-3xl">
        <form action={createLead} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('الاسم')}>
              <input name="name" required className={inputCls} />
            </Field>
            <Field label={t('التليفون')}>
              <input name="phone" dir="ltr" className={inputCls} />
            </Field>
            <Field label={t('جه منين')}>
              <select name="source" defaultValue="facebook" className={inputCls}>
                {Object.entries(tm(t, leadSourceLabel)).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('سأل على عربية معينة؟')}>
              <select name="car_id" defaultValue={sp.car ?? ''} className={inputCls}>
                <option value="">{t('لأ')}</option>
                {(cars ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.make} {c.model} {c.model_year ?? ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('عايز إيه')} hint={t('مثلًا: سيدان أوتوماتيك موديل 2020 أو أحدث')}>
              <input name="interest" className={inputCls} />
            </Field>
            <Field label={t('الميزانية')}>
              <input name="budget" type="number" min={0} step="1000" className={inputCls} />
            </Field>
            <Field label={t('أول متابعة')}>
              <input name="next_follow_up" type="date" defaultValue={tomorrow} className={inputCls} />
            </Field>
          </div>
          <Field label={t('ملاحظات')}>
            <textarea name="notes" rows={2} className={inputCls} />
          </Field>
          <SubmitButton>{t('حفظ')}</SubmitButton>
        </form>
      </Card>
    </>
  )
}
