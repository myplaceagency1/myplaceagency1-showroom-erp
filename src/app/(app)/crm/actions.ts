'use server'

import { redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { dbError, flash, num, str } from '@/lib/form'

const leadPath = (id: string) => `/crm/${id}`

export async function createLead(fd: FormData) {
  const { supabase, tenantId, user } = await getContext()
  const row = {
    tenant_id: tenantId,
    name: str(fd, 'name'),
    phone: str(fd, 'phone'),
    source: str(fd, 'source') ?? 'other',
    interest: str(fd, 'interest'),
    budget: num(fd, 'budget'),
    car_id: str(fd, 'car_id'),
    next_follow_up: str(fd, 'next_follow_up'),
    notes: str(fd, 'notes'),
    assigned_to: user.id,
  }
  if (!row.name) flash('/crm/new', 'error', 'اكتب اسم العميل')
  if (row.phone && fd.get('force') !== 'on') {
    const { data: dup } = await supabase.rpc('phone_exists', { p_tenant: tenantId, p_phone: row.phone })
    if (dup) {
      // نرجّع اللي اتكتب علشان ما يضيعش
      const keep = new URLSearchParams({ dup: String(dup) })
      for (const k of ['name', 'phone', 'source', 'interest', 'budget', 'next_follow_up', 'notes']) keep.set(k, String(fd.get(k) ?? ''))
      if (row.car_id) keep.set('car', row.car_id)
      redirect(`/crm/new?${keep}`)
    }
  }
  const { data, error } = await supabase.from('leads').insert(row).select('id').single()
  if (error) flash('/crm/new', 'error', dbError(error))
  redirect(`${leadPath(data.id)}?ok=${encodeURIComponent('اتسجل العميل المحتمل')}`)
}

/** العميل اللي اشترى بيتسجل لوحده كعميل في الأطراف عشان بياناته وكشف حسابه يفضلوا موجودين */
async function ensureCustomer(supabase: Awaited<ReturnType<typeof getContext>>['supabase'], tenantId: string, leadId: string) {
  const { data: lead } = await supabase.from('leads').select('name, phone, party_id').eq('id', leadId).single()
  if (!lead || lead.party_id) return
  let partyId: string | null = null
  if (lead.phone) {
    const { data: same } = await supabase.from('parties').select('id').eq('tenant_id', tenantId).eq('phone', lead.phone).limit(1)
    partyId = same?.[0]?.id ?? null
    if (partyId) await supabase.from('parties').update({ is_customer: true }).eq('id', partyId)
  }
  if (!partyId) {
    const { data: party } = await supabase
      .from('parties')
      .insert({ tenant_id: tenantId, name: lead.name, phone: lead.phone, is_customer: true })
      .select('id')
      .single()
    partyId = party?.id ?? null
  }
  if (partyId) await supabase.from('leads').update({ party_id: partyId }).eq('id', leadId)
}

export async function updateStage(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const id = str(fd, 'lead_id')!
  const stage = str(fd, 'stage')!
  const lostReason = str(fd, 'lost_reason')
  if (stage === 'lost' && !lostReason) flash(leadPath(id), 'error', 'اكتب سبب إنه ما اشتراش، ده بيفيد في تحليل المبيعات')
  const { error } = await supabase
    .from('leads')
    .update({ stage, lost_reason: stage === 'lost' ? lostReason : null, next_follow_up: str(fd, 'next_follow_up') })
    .eq('id', id)
  if (error) flash(leadPath(id), 'error', dbError(error))
  if (stage === 'won') await ensureCustomer(supabase, tenantId, id)
  await supabase.from('lead_activities').insert({ tenant_id: tenantId, lead_id: id, kind: 'note', notes: `المرحلة اتغيرت` + (lostReason ? `: ${lostReason}` : '') })
  flash(leadPath(id), 'ok', 'اتحدثت المرحلة')
}

export async function moveStage(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const id = str(fd, 'lead_id')!
  const stage = str(fd, 'stage')
  const { error } = await supabase.from('leads').update({ stage }).eq('id', id)
  if (error) flash('/crm', 'error', dbError(error))
  if (stage === 'won') {
    await ensureCustomer(supabase, tenantId, id)
    flash('/crm?v=won', 'ok', 'العميل اتنقل لـ"اشتروا" واتسجل في العملاء')
  }
  redirect('/crm')
}

const RESULTS = ['answered', 'no_answer', 'busy', 'wrong_number']
const INTERESTS = ['very_interested', 'interested', 'thinking', 'not_interested']

export async function addActivity(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const id = str(fd, 'lead_id')!
  const back = str(fd, 'back') ?? leadPath(id)
  const kind = str(fd, 'kind') ?? 'note'
  const result = kind === 'call' && RESULTS.includes(str(fd, 'result') ?? '') ? str(fd, 'result') : null
  const reached = kind !== 'note' && (kind !== 'call' || (result ?? 'answered') === 'answered')
  const interest = reached && INTERESTS.includes(str(fd, 'interest') ?? '') ? str(fd, 'interest') : null
  const notes = str(fd, 'notes')
  if (kind === 'note' && !notes) flash(back, 'error', 'اكتب الملاحظة')
  const { error } = await supabase.from('lead_activities').insert({ tenant_id: tenantId, lead_id: id, kind, result, interest, notes })
  if (error) flash(back, 'error', dbError(error))
  const next = str(fd, 'next_follow_up')
  const { data: lead } = await supabase.from('leads').select('stage').eq('id', id).single()
  const patch: Record<string, unknown> = {}
  if (fd.has('next_follow_up')) patch.next_follow_up = next
  if (reached && lead?.stage === 'new') patch.stage = 'contacted'
  if (kind === 'test_drive' && ['new', 'contacted', 'visit'].includes(lead?.stage)) patch.stage = 'test_drive'
  if (kind === 'visit' && ['new', 'contacted'].includes(lead?.stage)) patch.stage = 'visit'
  if (Object.keys(patch).length) await supabase.from('leads').update(patch).eq('id', id)
  flash(back, 'ok', kind === 'call' ? 'اتسجلت المكالمة' : 'اتسجلت المتابعة')
}

export async function updateLead(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'lead_id')!
  const { error } = await supabase
    .from('leads')
    .update({
      name: str(fd, 'name'),
      phone: str(fd, 'phone'),
      source: str(fd, 'source'),
      interest: str(fd, 'interest'),
      budget: num(fd, 'budget'),
      car_id: str(fd, 'car_id'),
      notes: str(fd, 'notes'),
    })
    .eq('id', id)
  if (error) flash(leadPath(id), 'error', dbError(error))
  flash(leadPath(id), 'ok', 'اتحفظت البيانات')
}

export async function convertToCustomer(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const id = str(fd, 'lead_id')!
  const { data: lead } = await supabase.from('leads').select('name, phone, party_id').eq('id', id).single()
  if (!lead) flash('/crm', 'error', 'العميل مش موجود')
  if (lead.party_id) flash(leadPath(id), 'ok', 'متسجل كعميل بالفعل')
  const { data: party, error } = await supabase
    .from('parties')
    .insert({ tenant_id: tenantId, name: lead.name, phone: lead.phone, is_customer: true })
    .select('id')
    .single()
  if (error) flash(leadPath(id), 'error', dbError(error))
  await supabase.from('leads').update({ party_id: party.id }).eq('id', id)
  flash(leadPath(id), 'ok', 'اتسجل كعميل في الأطراف، وتقدر تبيعله دلوقتي')
}

export async function addRequest(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const leadId = str(fd, 'lead_id')
  const back = leadId ? leadPath(leadId) : '/crm/requests'
  const make = str(fd, 'make')
  if (!make) flash(back, 'error', 'اكتب الماركة على الأقل')
  const { error } = await supabase.from('car_requests').insert({
    tenant_id: tenantId,
    lead_id: leadId,
    party_id: str(fd, 'party_id'),
    make,
    model: str(fd, 'model'),
    year_min: num(fd, 'year_min'),
    year_max: num(fd, 'year_max'),
    budget_max: num(fd, 'budget_max'),
    condition: str(fd, 'condition'),
    notes: str(fd, 'notes'),
  })
  if (error) flash(back, 'error', dbError(error))
  flash(back, 'ok', 'اتسجل الطلب، وهيظهر لما تدخل عربية مطابقة')
}

export async function closeRequest(fd: FormData) {
  const { supabase } = await getContext()
  const back = str(fd, 'back') ?? '/crm/requests'
  const { error } = await supabase.from('car_requests').update({ status: str(fd, 'status') ?? 'closed' }).eq('id', str(fd, 'request_id'))
  if (error) flash(back, 'error', dbError(error))
  flash(back, 'ok', 'اتقفل الطلب')
}
