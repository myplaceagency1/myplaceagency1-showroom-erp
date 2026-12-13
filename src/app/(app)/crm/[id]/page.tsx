import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getContext } from '@/lib/context'
import { Badge, Card, Field, Flash, LinkButton, Money, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { activityLabel, leadSourceLabel, leadStageLabel, leadStageTone } from '@/lib/labels'
import { fmtDate } from '@/lib/format'
import { addActivity, addRequest, closeRequest, convertToCustomer, updateLead, updateStage } from '../actions'

const dt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params
  const sp = await searchParams
  const { supabase, tenantId } = await getContext()
  const { data: lead } = await supabase
    .from('leads')
    .select('*, car:cars!leads_tenant_id_car_id_fkey(id, make, model, model_year, asking_price, status), party:parties!leads_tenant_id_party_id_fkey(id, name)')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .single()
  if (!lead) notFound()

  const [{ data: acts }, { data: reqs }, { data: cars }] = await Promise.all([
    supabase.from('lead_activities').select('*').eq('lead_id', id).order('at', { ascending: false }),
    supabase.from('car_requests').select('*').eq('lead_id', id).order('created_at', { ascending: false }),
    supabase.from('cars').select('id, make, model, model_year').eq('tenant_id', tenantId).in('status', ['available', 'reserved', 'in_maintenance']).order('make'),
  ])
  const reqIds = (reqs ?? []).map((r) => r.id)
  const { data: matches } = reqIds.length
    ? await supabase.from('request_matches').select('*').in('request_id', reqIds)
    : { data: [] }

  const car = lead.car as { id: string; make: string; model: string; model_year: number | null; asking_price: number | null; status: string } | null
  const party = lead.party as { id: string; name: string } | null
  const hid = <input type="hidden" name="lead_id" value={id} />
  const canSell = party && car && ['available', 'reserved', 'in_maintenance'].includes(car.status)

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {lead.name}
            <Badge tone={leadStageTone[lead.stage]}>{leadStageLabel[lead.stage]}</Badge>
          </span>
        }
        subtitle={
          <>
            {leadSourceLabel[lead.source]}
            {lead.phone && (
              <>
                {' · '}
                <a href={`tel:${lead.phone}`} dir="ltr" className="text-brand-700">
                  {lead.phone}
                </a>
                {' · '}
                <a href={`https://wa.me/${lead.phone.replace(/\D/g, '').replace(/^0/, '20')}`} target="_blank" className="text-brand-700">
                  واتساب
                </a>
              </>
            )}
            {' · '}اتسجل {fmtDate(lead.created_at)}
          </>
        }
        actions={
          <>
            {party ? (
              <LinkButton href={`/parties/${party.id}`} variant="secondary">
                حساب العميل
              </LinkButton>
            ) : (
              <form action={convertToCustomer}>
                {hid}
                <SubmitButton variant="secondary">تسجيله كعميل</SubmitButton>
              </form>
            )}
            {canSell && <LinkButton href={`/sales/new?car=${car.id}&party=${party.id}`}>بيعله العربية</LinkButton>}
          </>
        }
      />
      <Flash sp={sp} />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card title="تسجيل متابعة">
            <form action={addActivity} className="grid gap-4 sm:grid-cols-3">
              {hid}
              <Field label="النوع">
                <select name="kind" className={inputCls}>
                  {Object.entries(activityLabel).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="حصل إيه">
                  <input name="notes" required className={inputCls} placeholder="مثلًا: مهتم بس مستني مرتب الشهر" />
                </Field>
              </div>
              <Field label="المتابعة الجاية">
                <input name="next_follow_up" type="date" defaultValue={lead.next_follow_up ?? ''} className={inputCls} />
              </Field>
              <div className="flex items-end">
                <SubmitButton>حفظ المتابعة</SubmitButton>
              </div>
            </form>
          </Card>

          <Card title="سجل المتابعات">
            {acts?.length ? (
              <ol className="space-y-3">
                {acts.map((a) => (
                  <li key={a.id} className="flex gap-3 text-sm">
                    <span className="mt-0.5 shrink-0">
                      <Badge>{activityLabel[a.kind]}</Badge>
                    </span>
                    <div className="flex-1">
                      <p>{a.notes}</p>
                      <p className="text-xs text-gray-500">{dt.format(new Date(a.at))}</p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-gray-500">لسه مفيش متابعات.</p>
            )}
          </Card>

          <Card title="طلبات عربيات مش موجودة">
            {(reqs ?? []).map((r) => {
              const m = (matches ?? []).filter((x) => x.request_id === r.id)
              return (
                <div key={r.id} className="mb-4 rounded-lg border border-gray-200 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      {r.make} {r.model ?? ''} {r.year_min || r.year_max ? `(${r.year_min ?? '…'} - ${r.year_max ?? '…'})` : ''}
                      {r.budget_max && (
                        <span className="font-normal text-gray-600">
                          {' '}
                          لحد <Money v={r.budget_max} />
                        </span>
                      )}
                    </span>
                    {r.status === 'open' ? (
                      <form action={closeRequest}>
                        <input type="hidden" name="request_id" value={r.id} />
                        <input type="hidden" name="back" value={`/crm/${id}`} />
                        <button className="text-xs text-gray-600">قفل الطلب</button>
                      </form>
                    ) : (
                      <Badge>مقفول</Badge>
                    )}
                  </div>
                  {r.status === 'open' &&
                    (m.length ? (
                      <ul className="mt-2 space-y-1">
                        {m.map((x) => (
                          <li key={x.car_id}>
                            <Badge tone="green">مطابقة</Badge>{' '}
                            <Link href={`/cars/${x.car_id}`} className="text-brand-700">
                              {x.make} {x.model} {x.model_year ?? ''}
                            </Link>{' '}
                            {x.asking_price && <Money v={x.asking_price} className="text-gray-600" />}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs text-gray-500">مفيش عربية مطابقة في المخزون دلوقتي.</p>
                    ))}
                </div>
              )
            })}
            <form action={addRequest} className="grid gap-3 border-t border-gray-100 pt-4 sm:grid-cols-6">
              {hid}
              {party && <input type="hidden" name="party_id" value={party.id} />}
              <input name="make" required placeholder="الماركة" className={`${inputCls} sm:col-span-2`} />
              <input name="model" placeholder="الموديل" className={`${inputCls} sm:col-span-2`} />
              <input name="year_min" type="number" placeholder="من سنة" className={inputCls} />
              <input name="year_max" type="number" placeholder="لحد سنة" className={inputCls} />
              <input name="budget_max" type="number" placeholder="أقصى ميزانية" className={`${inputCls} sm:col-span-2`} />
              <select name="condition" className={`${inputCls} sm:col-span-2`}>
                <option value="">جديدة أو مستعملة</option>
                <option value="new">جديدة</option>
                <option value="used">مستعملة</option>
              </select>
              <div className="sm:col-span-2">
                <SubmitButton variant="secondary">إضافة طلب</SubmitButton>
              </div>
            </form>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="المرحلة">
            <form action={updateStage} className="space-y-3">
              {hid}
              <select name="stage" defaultValue={lead.stage} className={inputCls}>
                {Object.entries(leadStageLabel).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
              <input name="lost_reason" defaultValue={lead.lost_reason ?? ''} placeholder="لو ما اشتراش: السبب" className={inputCls} />
              <Field label="المتابعة الجاية">
                <input name="next_follow_up" type="date" defaultValue={lead.next_follow_up ?? ''} className={inputCls} />
              </Field>
              <SubmitButton variant="secondary">تحديث</SubmitButton>
            </form>
          </Card>

          <Card title="البيانات">
            <form action={updateLead} className="space-y-3">
              {hid}
              <Field label="الاسم">
                <input name="name" required defaultValue={lead.name} className={inputCls} />
              </Field>
              <Field label="التليفون">
                <input name="phone" dir="ltr" defaultValue={lead.phone ?? ''} className={inputCls} />
              </Field>
              <Field label="المصدر">
                <select name="source" defaultValue={lead.source} className={inputCls}>
                  {Object.entries(leadSourceLabel).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="العربية اللي سأل عليها">
                <select name="car_id" defaultValue={car?.id ?? ''} className={inputCls}>
                  <option value="">—</option>
                  {car && !(cars ?? []).some((c) => c.id === car.id) && (
                    <option value={car.id}>
                      {car.make} {car.model}
                    </option>
                  )}
                  {(cars ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.make} {c.model} {c.model_year ?? ''}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="عايز إيه">
                <input name="interest" defaultValue={lead.interest ?? ''} className={inputCls} />
              </Field>
              <Field label="الميزانية">
                <input name="budget" type="number" defaultValue={lead.budget ?? ''} className={inputCls} />
              </Field>
              <Field label="ملاحظات">
                <textarea name="notes" rows={2} defaultValue={lead.notes ?? ''} className={inputCls} />
              </Field>
              <SubmitButton variant="secondary">حفظ</SubmitButton>
            </form>
          </Card>
        </div>
      </div>
    </>
  )
}
