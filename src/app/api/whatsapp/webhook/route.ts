import { NextResponse, after } from 'next/server'
import crypto from 'node:crypto'
import { adminClient } from '@/lib/supabase/admin'
import { sendWhatsAppText } from '@/lib/whatsapp/send'
import { runWhatsAppAgent } from '@/lib/whatsapp/agent'
import { aiEnabled } from '@/lib/ai/client'

export const maxDuration = 60

/** ميتا بتتأكد من الرابط مرة واحدة وقت الإعداد */
export async function GET(req: Request) {
  const u = new URL(req.url)
  const mode = u.searchParams.get('hub.mode')
  const token = u.searchParams.get('hub.verify_token')
  const challenge = u.searchParams.get('hub.challenge')
  const db = adminClient()
  if (mode !== 'subscribe' || !token || !challenge || !db) return new NextResponse('forbidden', { status: 403 })
  const { data } = await db.from('whatsapp_accounts').select('tenant_id').eq('verify_token', token).limit(1)
  return data?.length ? new NextResponse(challenge, { status: 200 }) : new NextResponse('forbidden', { status: 403 })
}

type Inbound = {
  entry?: {
    changes?: {
      value?: {
        metadata?: { phone_number_id?: string }
        contacts?: { wa_id?: string; profile?: { name?: string } }[]
        messages?: { id: string; from: string; type: string; text?: { body?: string }; button?: { text?: string }; interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } } }[]
      }
    }[]
  }[]
}

export async function POST(req: Request) {
  const raw = await req.text()
  const db = adminClient()
  if (!db) return new NextResponse('not configured', { status: 503 })
  let payload: Inbound
  try {
    payload = JSON.parse(raw)
  } catch {
    return new NextResponse('bad json', { status: 400 })
  }

  for (const entry of payload.entry ?? []) {
    for (const ch of entry.changes ?? []) {
      const v = ch.value
      const phoneId = v?.metadata?.phone_number_id
      if (!phoneId || !v?.messages?.length) continue
      const { data: acc } = await db
        .from('whatsapp_accounts')
        .select('tenant_id, phone_number_id, access_token, app_secret, agent_enabled, agent_instructions')
        .eq('phone_number_id', phoneId)
        .maybeSingle()
      if (!acc) continue

      // التأكد إن الرسالة جاية فعلًا من ميتا
      if (acc.app_secret) {
        const sig = req.headers.get('x-hub-signature-256') ?? ''
        const expected = 'sha256=' + crypto.createHmac('sha256', acc.app_secret).update(raw).digest('hex')
        const ok = sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
        if (!ok) return new NextResponse('bad signature', { status: 401 })
      }

      for (const m of v.messages) {
        const body =
          m.text?.body ??
          m.button?.text ??
          m.interactive?.button_reply?.title ??
          m.interactive?.list_reply?.title ??
          (m.type !== 'text' ? `[${m.type}]` : '')
        if (!body) continue
        const profile = v.contacts?.find((c) => c.wa_id === m.from)?.profile?.name ?? null

        const { data: conv } = await db
          .from('wa_conversations')
          .upsert({ tenant_id: acc.tenant_id, wa_id: m.from, name: profile, last_message_at: new Date().toISOString() }, { onConflict: 'tenant_id,wa_id' })
          .select('id, tenant_id, wa_id, name, lead_id, agent_active, unread')
          .single()
        if (!conv) continue
        const { error: dup } = await db
          .from('wa_messages')
          .insert({ tenant_id: acc.tenant_id, conversation_id: conv.id, direction: 'in', sender: 'customer', body, wa_message_id: m.id })
        if (dup) continue // رسالة اتبعتت مرتين من ميتا
        await db.from('wa_conversations').update({ unread: (conv.unread ?? 0) + 1 }).eq('id', conv.id)

        if (acc.agent_enabled && conv.agent_active && aiEnabled()) {
          // الرد بعد ما نرجّع 200 لميتا عشان ماتعيدش الإرسال
          after(async () => {
            try {
              const { data: tn } = await db.from('tenants').select('name').eq('id', acc.tenant_id).single()
              const reply = await runWhatsAppAgent(db, acc, conv, tn?.name ?? '')
              if (!reply) return
              const id = await sendWhatsAppText(acc.phone_number_id, acc.access_token, conv.wa_id, reply)
              await db.from('wa_messages').insert({ tenant_id: acc.tenant_id, conversation_id: conv.id, direction: 'out', sender: 'agent', body: reply, wa_message_id: id })
              await db.from('wa_conversations').update({ last_message_at: new Date().toISOString() }).eq('id', conv.id)
            } catch (e) {
              console.error('whatsapp agent', e)
            }
          })
        }
      }
    }
  }
  return NextResponse.json({ ok: true })
}
