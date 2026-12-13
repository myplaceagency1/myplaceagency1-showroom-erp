'use server'

import { getContext } from '@/lib/context'
import { dbError } from '@/lib/form'
import { apptKindLabel } from '@/lib/labels'
import { localToUtc } from '@/lib/tz'
import type { Proposal } from '@/lib/ai/assistant'

const SOURCES = ['facebook', 'instagram', 'whatsapp', 'walk_in', 'phone', 'referral', 'website', 'other']
const isDay = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)
const isUuid = (v?: string) => !!v && /^[0-9a-f-]{36}$/i.test(v)

/** الموظف داس "تأكيد" على اقتراح المساعد. الحفظ بصلاحياته هو. */
export async function confirmProposal(p: Proposal): Promise<{ ok: boolean; message: string; href?: string }> {
  const { supabase, tenantId, user } = await getContext()
  if (p.kind === 'create_lead') {
    const d = p.data
    if (!d.name?.trim()) return { ok: false, message: 'الاسم ناقص' }
    const { data, error } = await supabase
      .from('leads')
      .insert({
        tenant_id: tenantId,
        name: d.name.trim().slice(0, 120),
        phone: d.phone?.slice(0, 30) || null,
        interest: d.interest?.slice(0, 500) || null,
        budget: typeof d.budget === 'number' ? d.budget : null,
        source: SOURCES.includes(d.source ?? '') ? d.source : 'other',
        next_follow_up: isDay(d.next_follow_up) ? d.next_follow_up : null,
        assigned_to: user.id,
      })
      .select('id')
      .single()
    if (error) return { ok: false, message: dbError(error) }
    return { ok: true, message: 'العميل اتضاف', href: `/crm/${data.id}` }
  }
  if (p.kind === 'create_appointment') {
    const d = p.data
    if (!isDay(d.date) || !/^\d{2}:\d{2}$/.test(d.time ?? '')) return { ok: false, message: 'اليوم أو الساعة مش مظبوطين' }
    const kind = d.kind in apptKindLabel ? d.kind : 'other'
    const start = localToUtc(d.date, d.time)
    const minutes = Math.min(Math.max(Number(d.minutes) || 60, 5), 600)
    const { data, error } = await supabase
      .from('appointments')
      .insert({
        tenant_id: tenantId,
        kind,
        title: (d.title || apptKindLabel[kind]).slice(0, 200),
        starts_at: start.toISOString(),
        ends_at: new Date(start.getTime() + minutes * 60000).toISOString(),
        lead_id: isUuid(d.lead_id) ? d.lead_id : null,
        car_id: isUuid(d.car_id) ? d.car_id : null,
        assigned_to: user.id,
        notes: d.notes?.slice(0, 1000) || null,
      })
      .select('id')
      .single()
    if (error) return { ok: false, message: dbError(error) }
    return { ok: true, message: 'الميعاد اتسجل', href: `/calendar/${data.id}` }
  }
  if (p.kind === 'add_lead_note') {
    if (!isUuid(p.data.lead_id) || !p.data.note?.trim()) return { ok: false, message: 'بيانات ناقصة' }
    const { error } = await supabase
      .from('lead_activities')
      .insert({ tenant_id: tenantId, lead_id: p.data.lead_id, kind: 'note', notes: p.data.note.slice(0, 2000) })
    if (error) return { ok: false, message: dbError(error) }
    return { ok: true, message: 'الملاحظة اتسجلت', href: `/crm/${p.data.lead_id}` }
  }
  return { ok: false, message: 'نوع مش معروف' }
}
