'use server'

import { redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { dbError, flash, num, str } from '@/lib/form'
import { apptKindLabel } from '@/lib/labels'
import { isDay, localToUtc } from '@/lib/tz'

const KINDS = Object.keys(apptKindLabel)

function readForm(fd: FormData, back: string) {
  const day = str(fd, 'day')
  const time = str(fd, 'time')
  const minutes = num(fd, 'minutes') ?? 60
  if (!isDay(day) || !time || !/^\d{2}:\d{2}$/.test(time)) flash(back, 'error', 'اختار اليوم والساعة')
  if (minutes < 5 || minutes > 24 * 60) flash(back, 'error', 'مدة الميعاد مش مظبوطة')
  const kind = str(fd, 'kind') ?? 'viewing'
  if (!KINDS.includes(kind)) flash(back, 'error', 'نوع الميعاد مش معروف')
  const starts = localToUtc(day, time)
  const ends = new Date(starts.getTime() + minutes * 60000)
  return {
    kind,
    title: str(fd, 'title'),
    starts_at: starts.toISOString(),
    ends_at: ends.toISOString(),
    lead_id: str(fd, 'lead_id'),
    party_id: str(fd, 'party_id'),
    car_id: str(fd, 'car_id'),
    assigned_to: str(fd, 'assigned_to'),
    branch_id: str(fd, 'branch_id'),
    notes: str(fd, 'notes'),
  }
}

/** لو مفيش عنوان: نوع الميعاد + اسم العميل أو العربية */
async function autoTitle(
  sb: Awaited<ReturnType<typeof getContext>>['supabase'],
  row: { kind: string; lead_id: string | null; party_id: string | null; car_id: string | null },
) {
  const bits = [apptKindLabel[row.kind]]
  if (row.lead_id) {
    const { data } = await sb.from('leads').select('name').eq('id', row.lead_id).maybeSingle()
    if (data?.name) bits.push(data.name)
  } else if (row.party_id) {
    const { data } = await sb.from('parties').select('name').eq('id', row.party_id).maybeSingle()
    if (data?.name) bits.push(data.name)
  }
  if (row.car_id) {
    const { data } = await sb.from('cars').select('make, model').eq('id', row.car_id).maybeSingle()
    if (data) bits.push(`${data.make} ${data.model}`)
  }
  return bits.join(' - ')
}

export async function createAppointment(fd: FormData) {
  const { supabase, tenantId, user } = await getContext()
  const back = '/calendar/new?' + new URLSearchParams({ date: String(fd.get('day') ?? '') }).toString()
  const row = readForm(fd, back)
  const title = row.title ?? (await autoTitle(supabase, row))
  const { data, error } = await supabase
    .from('appointments')
    .insert({ ...row, title, tenant_id: tenantId, assigned_to: row.assigned_to ?? user.id })
    .select('id')
    .single()
  if (error) flash(back, 'error', dbError(error))
  if (row.lead_id) {
    await supabase.from('lead_activities').insert({
      tenant_id: tenantId,
      lead_id: row.lead_id,
      kind: 'note',
      notes: `اتحدد ميعاد: ${title}`,
    })
  }
  redirect(`/calendar/${data.id}?ok=${encodeURIComponent('الميعاد اتسجل')}`)
}

export async function updateAppointment(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'id')!
  const back = `/calendar/${id}`
  const row = readForm(fd, back)
  const title = row.title ?? (await autoTitle(supabase, row))
  const { error } = await supabase.from('appointments').update({ ...row, title }).eq('id', id)
  if (error) flash(back, 'error', dbError(error))
  flash(back, 'ok', 'اتحفظت التعديلات')
}

export async function setAppointmentStatus(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const id = str(fd, 'id')!
  const status = str(fd, 'status')!
  if (!['scheduled', 'done', 'cancelled', 'no_show'].includes(status)) flash(`/calendar/${id}`, 'error', 'حالة مش معروفة')
  const { data, error } = await supabase
    .from('appointments')
    .update({ status })
    .eq('id', id)
    .select('lead_id, title')
    .single()
  if (error) flash(`/calendar/${id}`, 'error', dbError(error))
  if (data.lead_id && status !== 'scheduled') {
    const word = { done: 'تم', cancelled: 'اتلغى', no_show: 'العميل ما جاش' }[status]
    await supabase
      .from('lead_activities')
      .insert({ tenant_id: tenantId, lead_id: data.lead_id, kind: 'note', notes: `${data.title}: ${word}` })
  }
  flash(`/calendar/${id}`, 'ok', 'الحالة اتحدثت')
}

export async function deleteAppointment(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'id')!
  const { error } = await supabase.from('appointments').delete().eq('id', id)
  if (error) flash(`/calendar/${id}`, 'error', dbError(error))
  redirect(`/calendar?ok=${encodeURIComponent('الميعاد اتمسح')}`)
}
