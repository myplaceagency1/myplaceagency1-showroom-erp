'use server'

import type Anthropic from '@anthropic-ai/sdk'
import { getContext } from '@/lib/context'
import { AI_MODEL, aiClient } from './client'

export type Verdict = {
  row: number
  decision: 'qualified' | 'rejected' | 'review'
  reason: string
  name: string
  phone: string
  interest: string
  budget: number | null
  city: string
}

const TOOL: Anthropic.Tool = {
  name: 'classify',
  description: 'Return one verdict per input row.',
  input_schema: {
    type: 'object',
    properties: {
      verdicts: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            row: { type: 'integer' },
            decision: { type: 'string', enum: ['qualified', 'rejected', 'review'] },
            reason: { type: 'string', description: 'One short sentence, in the same language as the criteria' },
            name: { type: 'string' },
            phone: { type: 'string', description: 'Digits only, keep leading 0 or country code as given' },
            interest: { type: 'string', description: 'What car/need they expressed' },
            budget: { type: ['number', 'null'], description: 'Budget in EGP as a number, null if unknown' },
            city: { type: 'string' },
          },
          required: ['row', 'decision', 'reason', 'name', 'phone', 'interest', 'budget', 'city'],
        },
      },
    },
    required: ['verdicts'],
  },
}

/** بيقسم ليدز الحملة حسب شروط المعرض. الصفوف بتتبعت دفعات صغيرة عشان الدقة. */
export async function classifyLeads(header: string[], rows: string[][], criteria: string): Promise<{ error?: string; verdicts?: Verdict[] }> {
  const { allow } = await getContext()
  if (!allow('crm', 'create')) return { error: 'مش مسموح لك تضيف عملاء' }
  const ai = aiClient()
  if (!ai) return { error: 'not_configured' }
  if (!criteria.trim()) return { error: 'اكتب شروطك الأول' }
  const all = rows.slice(0, 500)
  const chunks: { start: number; rows: string[][] }[] = []
  for (let i = 0; i < all.length; i += 50) chunks.push({ start: i, rows: all.slice(i, i + 50) })

  const run = async (c: (typeof chunks)[number]) => {
    const table = c.rows.map((r, i) => ({ row: c.start + i, ...Object.fromEntries(header.map((h, j) => [h || `col${j + 1}`, String(r[j] ?? '').slice(0, 300)])) }))
    const res = await ai.messages.create({
      model: AI_MODEL,
      max_tokens: 8000,
      tools: [TOOL],
      tool_choice: { type: 'tool', name: 'classify' },
      system:
        'You screen car-showroom leads exported from ad campaigns (Facebook/Instagram lead forms, Google Sheets). ' +
        'Judge each row ONLY against the showroom criteria. Use "review" when data needed for a criterion is missing or ambiguous; ' +
        'use "rejected" only when a criterion is clearly not met, or the row is junk/test/duplicate/invalid phone. ' +
        'Extract the person\'s name, phone, interest, budget (convert words like "مليون ونص" to 1500000) and city from whatever columns exist.',
      messages: [
        {
          role: 'user',
          content: `Showroom criteria:\n${criteria.slice(0, 2000)}\n\nRows (JSON):\n${JSON.stringify(table)}\n\nReturn exactly one verdict for each of the ${c.rows.length} rows.`,
        },
      ],
    })
    const block = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
    return ((block?.input as { verdicts?: Verdict[] })?.verdicts ?? []).filter((v) => v.row >= c.start && v.row < c.start + c.rows.length)
  }

  try {
    const out: Verdict[] = []
    for (let i = 0; i < chunks.length; i += 3) {
      const part = await Promise.all(chunks.slice(i, i + 3).map(run))
      out.push(...part.flat())
    }
    return { verdicts: out.sort((a, b) => a.row - b.row) }
  } catch (e) {
    console.error('classifyLeads', e)
    return { error: 'حصلت مشكلة مع الذكاء الاصطناعي، جرّب تاني' }
  }
}

export async function importLeads(
  items: { name: string; phone: string; interest: string; budget: number | null; city: string; reason: string }[],
  opts: { source: string; assignees: string[]; followUp: string | null },
): Promise<{ error?: string; created?: number; skipped?: number }> {
  const { supabase, tenantId, user, allow } = await getContext()
  if (!allow('crm', 'create')) return { error: 'مش مسموح لك تضيف عملاء' }
  const SOURCES = ['facebook', 'instagram', 'whatsapp', 'walk_in', 'phone', 'referral', 'website', 'other']
  const clean = (p: string) => p.replace(/[^\d+]/g, '').slice(0, 20)
  const phones = items.map((i) => clean(i.phone)).filter(Boolean)
  const { data: existing } = phones.length
    ? await supabase.from('leads').select('phone').eq('tenant_id', tenantId).in('phone', phones)
    : { data: [] }
  const seen = new Set((existing ?? []).map((r) => r.phone))
  const assignees = opts.assignees.length ? opts.assignees : [user.id]
  const rows = []
  let skipped = 0
  for (const it of items.slice(0, 500)) {
    const phone = clean(it.phone)
    if (!it.name?.trim() || (phone && seen.has(phone))) {
      skipped++
      continue
    }
    if (phone) seen.add(phone)
    rows.push({
      tenant_id: tenantId,
      name: it.name.trim().slice(0, 120),
      phone: phone || null,
      interest: it.interest?.slice(0, 500) || null,
      budget: typeof it.budget === 'number' && it.budget > 0 ? it.budget : null,
      source: SOURCES.includes(opts.source) ? opts.source : 'facebook',
      assigned_to: assignees[rows.length % assignees.length],
      next_follow_up: opts.followUp,
      notes: [it.city && `المدينة: ${it.city}`, it.reason && `فلترة الذكاء الاصطناعي: ${it.reason}`].filter(Boolean).join('\n') || null,
    })
  }
  if (!rows.length) return { created: 0, skipped }
  const { error } = await supabase.from('leads').insert(rows)
  if (error) return { error: error.message.includes('row-level') ? 'مش مسموح لك تضيف عملاء' : 'حصل خطأ في الحفظ' }
  return { created: rows.length, skipped }
}
