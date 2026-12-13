import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getLang, getT, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, PageHeader, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { apptKindLabel, apptStatusLabel, apptStatusTone } from '@/lib/labels'
import { utcToLocal } from '@/lib/tz'
import { AppointmentForm } from '../form'
import { deleteAppointment, setAppointmentStatus, updateAppointment } from '../actions'

export default async function AppointmentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const t = await getT()
  const lang = await getLang()
  const { id } = await params
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  const { data: a } = await supabase
    .from('appointments')
    .select(
      '*, leads!appointments_tenant_id_lead_id_fkey(id, name, phone), parties!appointments_tenant_id_party_id_fkey(id, name, phone), cars!appointments_tenant_id_car_id_fkey(id, make, model, model_year)',
    )
    .eq('tenant_id', tenantId)
    .eq('id', id)
    .maybeSingle()
  if (!a) notFound()
  const { data: staff } = await supabase.rpc('calendar_staff', { p_tenant: tenantId })
  const owner = ((staff ?? []) as { user_id: string; full_name: string }[]).find((s) => s.user_id === a.assigned_to)

  const s = utcToLocal(a.starts_at)
  const e = utcToLocal(a.ends_at)
  const minutes = Math.round((Date.parse(a.ends_at) - Date.parse(a.starts_at)) / 60000)
  const dayFmt = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const contact = a.leads ?? a.parties
  const phone = contact?.phone as string | null | undefined
  const canEdit = allow('calendar', 'edit')

  return (
    <>
      <PageHeader
        title={a.title}
        subtitle={
          <>
            {tm(t, apptKindLabel)[a.kind]} · {dayFmt.format(new Date(`${s.day}T12:00:00Z`))} ·{' '}
            <span dir="ltr">
              {s.time} – {e.time}
            </span>
          </>
        }
        actions={<LinkButton href={`/calendar?view=week&d=${s.day}`} variant="secondary">{t('رجوع للتقويم')}</LinkButton>}
      />
      <Flash sp={sp} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <Card title={t('التفاصيل')}>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">{t('الحالة')}</dt>
                <dd>
                  <Badge tone={apptStatusTone[a.status]}>{tm(t, apptStatusLabel)[a.status]}</Badge>
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-gray-500">{t('المسؤول')}</dt>
                <dd>{owner?.full_name ?? '—'}</dd>
              </div>
              {a.leads && (
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-500">{t('العميل المحتمل')}</dt>
                  <dd>
                    <Link className="text-brand-700 hover:underline" href={`/crm/${a.leads.id}`}>
                      {a.leads.name}
                    </Link>
                  </dd>
                </div>
              )}
              {a.parties && (
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-500">{t('العميل')}</dt>
                  <dd>
                    <Link className="text-brand-700 hover:underline" href={`/parties/${a.parties.id}`}>
                      {a.parties.name}
                    </Link>
                  </dd>
                </div>
              )}
              {a.cars && (
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-500">{t('العربية')}</dt>
                  <dd>
                    <Link className="text-brand-700 hover:underline" href={`/cars/${a.cars.id}`}>
                      {a.cars.make} {a.cars.model} {a.cars.model_year ?? ''}
                    </Link>
                  </dd>
                </div>
              )}
              {phone && (
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-500">{t('التليفون')}</dt>
                  <dd className="flex gap-3" dir="ltr">
                    <a className="text-brand-700 hover:underline" href={`tel:${phone}`}>
                      {phone}
                    </a>
                    <a
                      className="text-green-700 hover:underline"
                      target="_blank"
                      rel="noreferrer"
                      href={`https://wa.me/${phone.replace(/\D/g, '').replace(/^0/, '20')}`}
                    >
                      WhatsApp
                    </a>
                  </dd>
                </div>
              )}
              {a.notes && <p className="whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-gray-700">{a.notes}</p>}
            </dl>
          </Card>

          {canEdit && (
            <Card title={t('تحديث الحالة')}>
              <div className="flex flex-wrap gap-2">
                {Object.entries(tm(t, apptStatusLabel))
                  .filter(([k]) => k !== a.status)
                  .map(([k, l]) => (
                    <form key={k} action={setAppointmentStatus}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="status" value={k} />
                      <SubmitButton variant={k === 'done' ? 'primary' : 'secondary'}>{l}</SubmitButton>
                    </form>
                  ))}
              </div>
            </Card>
          )}

          {allow('calendar', 'delete') && (
            <form action={deleteAppointment}>
              <input type="hidden" name="id" value={a.id} />
              <SubmitButton variant="danger" confirm={t('متأكد إنك عايز تمسح الميعاد؟')}>
                {t('مسح الميعاد')}
              </SubmitButton>
            </form>
          )}
        </div>

        {canEdit && (
          <Card title={t('تعديل الميعاد')} className="lg:col-span-2">
            <AppointmentForm
              action={updateAppointment}
              submit="حفظ التعديلات"
              d={{
                id: a.id,
                kind: a.kind,
                title: a.title,
                day: s.day,
                time: s.time,
                minutes,
                lead_id: a.lead_id,
                party_id: a.party_id,
                car_id: a.car_id,
                assigned_to: a.assigned_to,
                branch_id: a.branch_id,
                notes: a.notes,
              }}
            />
          </Card>
        )}
      </div>
    </>
  )
}
