import 'server-only'
import type Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AI_MODEL, aiClient, textOf } from '@/lib/ai/client'
import { runReadTool } from '@/lib/ai/tools'
import { localToUtc, todayLocal } from '@/lib/tz'

type Account = { tenant_id: string; agent_instructions: string | null }
type Conv = { id: string; tenant_id: string; wa_id: string; name: string | null; lead_id: string | null }

const TOOLS: Anthropic.Tool[] = [
  {
    name: 'search_cars',
    description: 'Search the showroom stock that is for sale. Only mention cars returned by this tool.',
    input_schema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'make/model/color' },
        max_price: { type: 'number' },
        min_price: { type: 'number' },
        min_year: { type: 'number' },
        condition: { type: 'string', enum: ['new', 'used'] },
      },
    },
  },
  {
    name: 'save_lead',
    description:
      'Create or update this customer in the showroom CRM. Call it as soon as you learn their name or what they want, and again when you learn more (budget, car, timing).',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        interest: { type: 'string', description: 'Car/need in their words, plus city if mentioned' },
        budget: { type: 'number', description: 'EGP' },
        car_id: { type: 'string', description: 'UUID from search_cars if they chose a specific car' },
        stage: { type: 'string', enum: ['new', 'contacted', 'negotiation'] },
      },
    },
  },
  {
    name: 'book_viewing',
    description: 'Book a showroom visit / test drive after the customer agreed on a day and time.',
    input_schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['viewing', 'test_drive'] },
        date: { type: 'string', description: 'YYYY-MM-DD (Cairo)' },
        time: { type: 'string', description: 'HH:MM 24h (Cairo), showroom hours 10:00-21:00' },
        car_id: { type: 'string' },
      },
      required: ['kind', 'date', 'time'],
    },
  },
  {
    name: 'handoff_to_staff',
    description: 'Stop answering and hand the chat to a human salesperson (complaints, price negotiation beyond listed price, anything unsure).',
    input_schema: { type: 'object', properties: { reason: { type: 'string' } }, required: ['reason'] },
  },
]

async function ensureLead(db: SupabaseClient, conv: Conv, patch: Record<string, unknown>) {
  const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined && v !== null && v !== ''))
  if (conv.lead_id) {
    await db.from('leads').update({ ...clean, updated_at: new Date().toISOString() }).eq('id', conv.lead_id).eq('tenant_id', conv.tenant_id)
    return conv.lead_id
  }
  const { data } = await db
    .from('leads')
    .insert({ tenant_id: conv.tenant_id, name: (clean.name as string) || conv.name || conv.wa_id, phone: conv.wa_id, source: 'whatsapp', ...clean })
    .select('id')
    .single()
  if (data) {
    conv.lead_id = data.id
    await db.from('wa_conversations').update({ lead_id: data.id }).eq('id', conv.id)
  }
  return conv.lead_id
}

/** بيرد على آخر رسالة من العميل. بيرجع نص الرد، أو null لو اتحول لموظف. */
export async function runWhatsAppAgent(db: SupabaseClient, account: Account, conv: Conv, showroomName: string): Promise<string | null> {
  const ai = aiClient()
  if (!ai) return null
  const { data: hist } = await db
    .from('wa_messages')
    .select('direction, body')
    .eq('conversation_id', conv.id)
    .order('created_at', { ascending: false })
    .limit(20)
  const msgs: Anthropic.MessageParam[] = []
  for (const m of (hist ?? []).reverse()) {
    const role = m.direction === 'in' ? 'user' : 'assistant'
    const last = msgs[msgs.length - 1]
    if (last && last.role === role) last.content = `${last.content}\n${m.body}`
    else msgs.push({ role, content: m.body })
  }
  while (msgs.length && msgs[0].role !== 'user') msgs.shift()
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return null

  const system = `You are the WhatsApp sales assistant of "${showroomName}", a car showroom in Egypt. Today is ${todayLocal()} (Africa/Cairo).
Customer's WhatsApp number: ${conv.wa_id}${conv.name ? `, profile name: ${conv.name}` : ''}.
- Reply in the customer's language; default to friendly Egyptian Arabic. Keep messages short (WhatsApp style), no markdown tables.
- Only talk about cars returned by search_cars, with their real asking price. Never invent cars, prices, discounts, finance approvals or availability.
- Goal: understand what they want (car type, budget, cash or bank finance, city), save it with save_lead, and invite them to visit; book with book_viewing once they pick a day/time.
- If they ask for a discount, complain, or anything you are unsure about, call handoff_to_staff and tell them a sales rep will reply shortly.
${account.agent_instructions ? `Showroom instructions:\n${account.agent_instructions.slice(0, 3000)}` : ''}`

  for (let i = 0; i < 5; i++) {
    const res = await ai.messages.create({ model: AI_MODEL, max_tokens: 800, system, tools: TOOLS, messages: msgs })
    if (res.stop_reason !== 'tool_use') return textOf(res.content) || null
    msgs.push({ role: 'assistant', content: res.content })
    const results: Anthropic.ToolResultBlockParam[] = []
    let handedOff = false
    for (const b of res.content) {
      if (b.type !== 'tool_use') continue
      const a = (b.input ?? {}) as Record<string, string | number | undefined>
      let out: unknown = { ok: true }
      if (b.name === 'search_cars') {
        out = await runReadTool(db, conv.tenant_id, 'search_cars', { ...a, status: 'available' })
      } else if (b.name === 'save_lead') {
        await ensureLead(db, conv, {
          name: a.name,
          interest: a.interest,
          budget: typeof a.budget === 'number' ? a.budget : undefined,
          car_id: typeof a.car_id === 'string' && /^[0-9a-f-]{36}$/i.test(a.car_id) ? a.car_id : undefined,
          stage: a.stage,
        })
      } else if (b.name === 'book_viewing') {
        const date = String(a.date ?? '')
        const time = String(a.time ?? '')
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) out = { error: 'bad date/time' }
        else {
          const leadId = await ensureLead(db, conv, { stage: 'visit' })
          const start = localToUtc(date, time)
          const { error } = await db.from('appointments').insert({
            tenant_id: conv.tenant_id,
            kind: a.kind === 'test_drive' ? 'test_drive' : 'viewing',
            title: `${a.kind === 'test_drive' ? 'تجربة قيادة' : 'معاينة'} - ${conv.name || conv.wa_id} (واتساب)`,
            starts_at: start.toISOString(),
            ends_at: new Date(start.getTime() + 60 * 60000).toISOString(),
            lead_id: leadId,
            car_id: typeof a.car_id === 'string' && /^[0-9a-f-]{36}$/i.test(a.car_id) ? a.car_id : null,
            notes: 'اتحجز أوتوماتيك من وكيل واتساب',
          })
          out = error ? { error: 'slot not available, offer another time' } : { ok: true, booked: { date, time } }
        }
      } else if (b.name === 'handoff_to_staff') {
        handedOff = true
        await db.from('wa_conversations').update({ agent_active: false }).eq('id', conv.id)
        const leadId = await ensureLead(db, conv, {})
        if (leadId)
          await db.from('lead_activities').insert({ tenant_id: conv.tenant_id, lead_id: leadId, kind: 'whatsapp', notes: `الوكيل حوّل المحادثة لموظف: ${a.reason ?? ''}` })
      }
      results.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(out).slice(0, 15000) })
    }
    msgs.push({ role: 'user', content: results })
    if (handedOff) {
      const fin = await ai.messages.create({ model: AI_MODEL, max_tokens: 300, system, messages: msgs })
      return textOf(fin.content) || null
    }
  }
  return null
}
