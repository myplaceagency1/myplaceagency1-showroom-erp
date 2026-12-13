import { redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Flash, PageHeader, type SP } from '@/components/ui'
import { isDay, todayLocal, utcToLocal } from '@/lib/tz'
import { AppointmentForm } from '../form'
import { createAppointment } from '../actions'

export default async function NewAppointment({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { allow } = await getContext()
  if (!allow('calendar', 'create')) redirect('/calendar')

  // الساعة الجاية مقربة لأقرب نص ساعة
  const now = utcToLocal(new Date(Date.now() + 60 * 60000))
  const [h, m] = now.time.split(':').map(Number)
  const nextSlot = `${String(m >= 30 ? Math.min(h + 1, 23) : h).padStart(2, '0')}:${m >= 30 ? '00' : '30'}`
  const day = isDay(sp.date) ? sp.date : todayLocal()

  return (
    <>
      <PageHeader title={t('ميعاد جديد')} />
      <Flash sp={sp} />
      <Card className="max-w-3xl">
        <AppointmentForm
          action={createAppointment}
          submit="حفظ الميعاد"
          d={{
            kind: sp.kind ?? (sp.car && !sp.lead ? 'viewing' : sp.lead ? 'follow_up' : 'viewing'),
            day,
            time: sp.time && /^\d{2}:\d{2}$/.test(sp.time) ? sp.time : day === todayLocal() ? nextSlot : '11:00',
            lead_id: sp.lead ?? null,
            party_id: sp.party ?? null,
            car_id: sp.car ?? null,
          }}
        />
      </Card>
    </>
  )
}
