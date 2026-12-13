import { getT, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Field, inputCls } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { apptKindLabel } from '@/lib/labels'
import { listBranches, listParties } from '@/lib/lookups'

export type ApptDefaults = {
  id?: string
  kind?: string
  title?: string | null
  day: string
  time: string
  minutes?: number
  lead_id?: string | null
  party_id?: string | null
  car_id?: string | null
  assigned_to?: string | null
  branch_id?: string | null
  notes?: string | null
}

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240]

export async function AppointmentForm({
  action,
  d,
  submit,
}: {
  action: (fd: FormData) => Promise<void>
  d: ApptDefaults
  submit: string
}) {
  const t = await getT()
  const { supabase, tenantId, user, allow } = await getContext()
  const [{ data: leads }, parties, { data: cars }, { data: staff }, branches] = await Promise.all([
    allow('crm')
      ? supabase
          .from('leads')
          .select('id, name, phone')
          .eq('tenant_id', tenantId)
          .not('stage', 'in', '(won,lost)')
          .order('created_at', { ascending: false })
          .limit(300)
      : Promise.resolve({ data: [] as { id: string; name: string; phone: string | null }[] }),
    allow('parties') ? listParties(supabase, tenantId, 'is_customer') : Promise.resolve([]),
    allow('cars')
      ? supabase
          .from('cars')
          .select('id, make, model, model_year, plate_no')
          .eq('tenant_id', tenantId)
          .in('status', ['available', 'reserved', 'in_maintenance', 'draft', 'sold'])
          .order('make')
      : Promise.resolve({ data: [] as { id: string; make: string; model: string; model_year: number | null; plate_no: string | null }[] }),
    supabase.rpc('calendar_staff', { p_tenant: tenantId }),
    listBranches(supabase, tenantId),
  ])
  const durations = DURATIONS.includes(d.minutes ?? 60) ? DURATIONS : [...DURATIONS, d.minutes!].sort((a, b) => a - b)

  return (
    <form action={action} className="space-y-4">
      {d.id && <input type="hidden" name="id" value={d.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('نوع الميعاد')}>
          <select name="kind" defaultValue={d.kind ?? 'viewing'} className={inputCls}>
            {Object.entries(tm(t, apptKindLabel)).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('العنوان')} hint={t('لو سبته فاضي هيتكتب لوحده من النوع واسم العميل')}>
          <input name="title" defaultValue={d.title ?? ''} className={inputCls} />
        </Field>
        <Field label={t('اليوم')}>
          <input name="day" type="date" required defaultValue={d.day} className={inputCls} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('الساعة')}>
            <input name="time" type="time" required step={300} defaultValue={d.time} className={inputCls} />
          </Field>
          <Field label={t('المدة')}>
            <select name="minutes" defaultValue={String(d.minutes ?? 60)} className={inputCls}>
              {durations.map((m) => (
                <option key={m} value={m}>
                  {m < 60 ? `${m} ${t('دقيقة')}` : `${m / 60} ${t('ساعة')}`}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {(leads ?? []).length > 0 && (
          <Field label={t('العميل المحتمل')}>
            <select name="lead_id" defaultValue={d.lead_id ?? ''} className={inputCls}>
              <option value="">—</option>
              {(leads ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} {l.phone ? `(${l.phone})` : ''}
                </option>
              ))}
            </select>
          </Field>
        )}
        {parties.length > 0 && (
          <Field label={t('العميل')}>
            <select name="party_id" defaultValue={d.party_id ?? ''} className={inputCls}>
              <option value="">—</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {(cars ?? []).length > 0 && (
          <Field label={t('العربية')}>
            <select name="car_id" defaultValue={d.car_id ?? ''} className={inputCls}>
              <option value="">—</option>
              {(cars ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.make} {c.model} {c.model_year ?? ''} {c.plate_no ? `· ${c.plate_no}` : ''}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label={t('المسؤول')}>
          <select name="assigned_to" defaultValue={d.assigned_to ?? user.id} className={inputCls}>
            {((staff ?? []) as { user_id: string; full_name: string }[]).map((s) => (
              <option key={s.user_id} value={s.user_id}>
                {s.full_name}
              </option>
            ))}
          </select>
        </Field>
        {branches.length > 1 && (
          <Field label={t('الفرع')}>
            <select name="branch_id" defaultValue={d.branch_id ?? ''} className={inputCls}>
              <option value="">—</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      <Field label={t('ملاحظات')}>
        <textarea name="notes" rows={2} defaultValue={d.notes ?? ''} className={inputCls} />
      </Field>
      <SubmitButton>{t(submit)}</SubmitButton>
    </form>
  )
}
