import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Field, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { PrepTaskRow, type PrepTask } from '@/components/prep-task-row'
import { fmtDate } from '@/lib/format'
import { todayLocal } from '@/lib/tz'
import { inspectionItems, inspectionStates, type InspectionItems } from '@/lib/car-cycle'
import { addPrepTask, saveInspection } from '../../cycle-actions'

type Inspection = { id: string; inspected_on: string; mileage_km: number | null; items: InspectionItems; notes: string | null; created_by: string }
const tone = { good: 'green', repair: 'amber', bad: 'red', na: 'gray' } as const

export default async function CarPrep({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const t = await getT()
  const { id } = await params
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('cars')) redirect('/dashboard')
  const { data: car } = await supabase.from('cars').select('id, make, model, model_year, vin, mileage_km').eq('id', id).eq('tenant_id', tenantId).single()
  if (!car) notFound()
  const [{ data: insp }, { data: tasks }, { data: members }] = await Promise.all([
    supabase.from('car_inspections').select('*').eq('tenant_id', tenantId).eq('car_id', id).order('created_at', { ascending: false }).limit(20),
    supabase.from('car_prep_tasks').select('*').eq('tenant_id', tenantId).eq('car_id', id).order('created_at'),
    supabase.rpc('team_members', { p_tenant: tenantId }),
  ])
  const list = (insp ?? []) as Inspection[]
  const last = list[0]
  const people = (members ?? []) as { user_id: string; full_name: string }[]
  const nameOf = (u: string | null) => people.find((p) => p.user_id === u)?.full_name
  const canEdit = allow('cars', 'edit')
  const hid = <input type="hidden" name="car_id" value={id} />

  return (
    <>
      <Link href={`/cars/${id}`} className="mb-3 inline-flex min-h-10 items-center text-sm font-semibold text-brand-700">{t('رجوع لملف العربية')}</Link>
      <PageHeader title={`${t('فحص وتجهيز')} ${car.make} ${car.model} ${car.model_year ?? ''}`} subtitle={<span className="font-mono">{car.vin}</span>} />
      <Flash sp={sp} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card title={t('مهام تجهيز العربية')}>
          {tasks?.length ? (
            <ul className="-mt-3 mb-4 divide-y divide-gray-100">
              {(tasks as PrepTask[]).map((x) => <PrepTaskRow key={x.id} task={x} today={todayLocal()} canEdit={canEdit} person={nameOf(x.assignee)} />)}
            </ul>
          ) : (
            <p className="mb-4 text-sm text-gray-500">{t('مفيش مهام تجهيز للعربية دي')}</p>
          )}
          {canEdit && (
            <form action={addPrepTask} className="grid gap-4 border-t border-gray-100 pt-4 sm:grid-cols-2">
              {hid}
              <div className="sm:col-span-2"><Field label={t('المطلوب عمله')}><input name="title" required maxLength={200} className={inputCls} /></Field></div>
              <Field label={t('المسؤول')}>
                <select name="assignee" className={inputCls}>
                  <option value="">—</option>
                  {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.full_name}</option>)}
                </select>
              </Field>
              <Field label={t('الميعاد')}><input name="due_date" type="date" className={inputCls} /></Field>
              <Field label={t('تكلفة متوقعة')} hint={t('التكلفة الفعلية بتتسجل من مصاريف العربية')}><input name="est_cost" type="number" min={0} step="0.01" className={inputCls} /></Field>
              <div className="self-end"><SubmitButton>{t('إضافة مهمة تجهيز')}</SubmitButton></div>
            </form>
          )}
        </Card>
        <Card title={t('آخر نتيجة فحص')}>
          {last ? (
            <>
              <p className="mb-3 text-sm text-gray-500">{fmtDate(last.inspected_on)} · {nameOf(last.created_by) ?? '—'}{last.mileage_km != null && ` · ${last.mileage_km.toLocaleString('en-US')} ${t('كم')}`}</p>
              <ul className="divide-y divide-gray-100 text-sm">
                {Object.entries(inspectionItems).map(([k, l]) => {
                  const x = last.items[k] ?? { s: 'na' as const }
                  return (
                    <li key={k} className="flex items-center justify-between gap-3 py-2">
                      <span>{t(l)}{x.n && <span className="block text-xs text-gray-500">{x.n}</span>}</span>
                      <Badge tone={tone[x.s]}>{t(inspectionStates[x.s])}</Badge>
                    </li>
                  )
                })}
              </ul>
              {last.notes && <p className="mt-3 text-sm">{last.notes}</p>}
              {list.length > 1 && <p className="mt-3 text-xs text-gray-500">{t('فحوصات قبل كده')}: {list.slice(1).map((x) => fmtDate(x.inspected_on)).join('، ')}</p>}
            </>
          ) : (
            <p className="text-sm text-gray-500">{t('العربية دي لسه ما اتفحصتش')}</p>
          )}
        </Card>
      </div>
      {canEdit && (
        <Card title={t('فحص جديد')} className="mt-6">
          <form action={saveInspection} className="space-y-4">
            {hid}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('تاريخ الفحص')}><input name="inspected_on" type="date" defaultValue={todayLocal()} max={todayLocal()} className={inputCls} /></Field>
              <Field label={t('الكيلومترات')}><input name="mileage_km" type="number" min={0} defaultValue={car.mileage_km ?? ''} className={inputCls} /></Field>
            </div>
            <ul className="divide-y divide-gray-100">
              {Object.entries(inspectionItems).map(([k, l]) => (
                <li key={k} className="grid items-center gap-2 py-3 sm:grid-cols-[11rem_11rem_1fr]">
                  <span className="text-sm font-medium">{t(l)}</span>
                  <select name={`s_${k}`} defaultValue="na" aria-label={t(l)} className={inputCls}>
                    {Object.entries(inspectionStates).map(([s, x]) => <option key={s} value={s}>{t(x)}</option>)}
                  </select>
                  <input name={`n_${k}`} maxLength={300} placeholder={t('ملاحظة')} aria-label={`${t('ملاحظة')} ${t(l)}`} className={inputCls} />
                </li>
              ))}
            </ul>
            <Field label={t('ملاحظات')}><textarea name="notes" rows={2} maxLength={2000} className={inputCls} /></Field>
            <SubmitButton>{t('حفظ الفحص')}</SubmitButton>
          </form>
        </Card>
      )}
    </>
  )
}
