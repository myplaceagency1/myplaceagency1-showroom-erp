import type Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AI_MODEL, aiClient, textOf } from './client'
import { READ_TOOLS, runReadTool } from './tools'
import { todayLocal } from '@/lib/tz'

/** أي تغيير في البيانات بيرجع "اقتراح" والموظف لازم يدوس تأكيد بنفسه */
export type Proposal =
  | { kind: 'create_lead'; data: { name: string; phone?: string; interest?: string; budget?: number; source?: string; next_follow_up?: string } }
  | { kind: 'create_appointment'; data: { kind: string; title?: string; date: string; time: string; minutes?: number; lead_id?: string; car_id?: string; notes?: string } }
  | { kind: 'add_lead_note'; data: { lead_id: string; note: string } }

const WRITE_TOOLS: Anthropic.Tool[] = [
  {
    name: 'propose_create_lead',
    description: 'Propose adding a new CRM lead. The user must confirm in the UI before it is saved.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        phone: { type: 'string' },
        interest: { type: 'string', description: 'What car/they want, in their words' },
        budget: { type: 'number' },
        source: { type: 'string', enum: ['facebook', 'instagram', 'whatsapp', 'walk_in', 'phone', 'referral', 'website', 'other'] },
        next_follow_up: { type: 'string', description: 'YYYY-MM-DD' },
      },
      required: ['name'],
    },
  },
  {
    name: 'propose_create_appointment',
    description: 'Propose a calendar appointment (viewing, test drive, delivery, follow-up, meeting). User confirms before saving.',
    input_schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['viewing', 'test_drive', 'delivery', 'follow_up', 'meeting', 'inspection', 'other'] },
        title: { type: 'string' },
        date: { type: 'string', description: 'YYYY-MM-DD, Cairo local' },
        time: { type: 'string', description: 'HH:MM 24h, Cairo local' },
        minutes: { type: 'number' },
        lead_id: { type: 'string', description: 'UUID from list_leads, if known' },
        car_id: { type: 'string', description: 'UUID from search_cars, if known' },
        notes: { type: 'string' },
      },
      required: ['kind', 'date', 'time'],
    },
  },
  {
    name: 'propose_add_lead_note',
    description: 'Propose adding a note to an existing lead (UUID from list_leads). User confirms before saving.',
    input_schema: { type: 'object', properties: { lead_id: { type: 'string' }, note: { type: 'string' } }, required: ['lead_id', 'note'] },
  },
]

export type ChatMsg = { role: 'user' | 'assistant'; content: string }

export async function runAssistant(opts: {
  sb: SupabaseClient
  tenantId: string
  tenantName: string
  userName: string
  roleName: string
  lang: 'ar' | 'en'
  messages: ChatMsg[]
}): Promise<{ text: string; proposals: Proposal[] }> {
  const ai = aiClient()
  if (!ai) return { text: '', proposals: [] }
  const system = `You are the built-in assistant of "${opts.tenantName}", a car showroom using the Maaradak ERP.
You are talking to ${opts.userName} (role: ${opts.roleName}). Today is ${todayLocal()} (Africa/Cairo). Currency: EGP.
- Answer using the tools; never invent numbers, cars, customers or balances. If a tool returns "no access", tell the user their role cannot see that.
- To change data, call a propose_* tool. Nothing is saved until the user presses Confirm, so say "I prepared it, confirm below" — never claim it was saved.
- Reply in the user's language and dialect (Egyptian Arabic if they write Egyptian Arabic). Be brief and practical; use short lists for multiple items. Format money with thousands separators.`

  const tools = [...READ_TOOLS, ...WRITE_TOOLS]
  const msgs: Anthropic.MessageParam[] = opts.messages.slice(-20).map((m) => ({ role: m.role, content: m.content }))
  const proposals: Proposal[] = []

  for (let i = 0; i < 6; i++) {
    const res = await ai.messages.create({ model: AI_MODEL, max_tokens: 1500, system, tools, messages: msgs })
    if (res.stop_reason !== 'tool_use') return { text: textOf(res.content), proposals }
    msgs.push({ role: 'assistant', content: res.content })
    const results: Anthropic.ToolResultBlockParam[] = []
    for (const b of res.content) {
      if (b.type !== 'tool_use') continue
      const input = (b.input ?? {}) as Record<string, unknown>
      let out: unknown
      if (b.name === 'propose_create_lead') {
        proposals.push({ kind: 'create_lead', data: input as Extract<Proposal, { kind: 'create_lead' }>['data'] })
        out = { status: 'shown to user for confirmation' }
      } else if (b.name === 'propose_create_appointment') {
        proposals.push({ kind: 'create_appointment', data: input as Extract<Proposal, { kind: 'create_appointment' }>['data'] })
        out = { status: 'shown to user for confirmation' }
      } else if (b.name === 'propose_add_lead_note') {
        proposals.push({ kind: 'add_lead_note', data: input as Extract<Proposal, { kind: 'add_lead_note' }>['data'] })
        out = { status: 'shown to user for confirmation' }
      } else {
        out = await runReadTool(opts.sb, opts.tenantId, b.name, input)
      }
      results.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(out).slice(0, 20000) })
    }
    msgs.push({ role: 'user', content: results })
  }
  return { text: opts.lang === 'ar' ? 'الطلب محتاج خطوات كتير، جرّب تسأل بشكل أبسط.' : 'That needed too many steps; try a simpler question.', proposals }
}
