import { getContext } from '@/lib/context'
import { Card, Field, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { leadSourceLabel } from '@/lib/labels'
import { createLead } from '../actions'

export default async function NewLead({ searchParams }: { searchParams: SP }) {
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
      <PageHeader title="عميل محتمل جديد" />
      <Flash sp={sp} />
      <Card className="max-w-3xl">
        <form action={createLead} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="الاسم">
              <input name="name" required className={inputCls} />
            </Field>
            <Field label="التليفون">
              <input name="phone" dir="ltr" className={inputCls} />
            </Field>
            <Field label="جه منين">
              <select name="source" defaultValue="facebook" className={inputCls}>
                {Object.entries(leadSourceLabel).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="سأل على عربية معينة؟">
              <select name="car_id" defaultValue={sp.car ?? ''} className={inputCls}>
                <option value="">لأ</option>
                {(cars ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.make} {c.model} {c.model_year ?? ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="عايز إيه" hint="مثلًا: سيدان أوتوماتيك موديل 2020 أو أحدث">
              <input name="interest" className={inputCls} />
            </Field>
            <Field label="الميزانية">
              <input name="budget" type="number" min={0} step="1000" className={inputCls} />
            </Field>
            <Field label="أول متابعة">
              <input name="next_follow_up" type="date" defaultValue={tomorrow} className={inputCls} />
            </Field>
          </div>
          <Field label="ملاحظات">
            <textarea name="notes" rows={2} className={inputCls} />
          </Field>
          <SubmitButton>حفظ</SubmitButton>
        </form>
      </Card>
    </>
  )
}
