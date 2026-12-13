import { NextResponse } from 'next/server'
import { getContext } from '@/lib/context'
import { getLang } from '@/lib/i18n'
import { aiEnabled } from '@/lib/ai/client'
import { runAssistant, type ChatMsg } from '@/lib/ai/assistant'

export const maxDuration = 60

export async function POST(req: Request) {
  if (!aiEnabled()) return NextResponse.json({ error: 'not_configured' }, { status: 503 })
  const ctx = await getContext()
  const lang = await getLang()
  const body = (await req.json().catch(() => null)) as { messages?: ChatMsg[] } | null
  const messages = (body?.messages ?? [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }))
  if (!messages.length || messages[messages.length - 1].role !== 'user') return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  const { data: me } = await ctx.supabase.from('profiles').select('full_name').eq('id', ctx.user.id).single()
  try {
    const out = await runAssistant({
      sb: ctx.supabase,
      tenantId: ctx.tenantId,
      tenantName: ctx.tenantName,
      userName: me?.full_name || ctx.user.email || '',
      roleName: (lang === 'en' ? ctx.roleName?.name_en : ctx.roleName?.name_ar) ?? '',
      lang,
      messages,
    })
    return NextResponse.json(out)
  } catch (e) {
    console.error('assistant', e)
    return NextResponse.json({ error: 'ai_error' }, { status: 502 })
  }
}
