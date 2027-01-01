import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadNotices, type Notice } from '@/lib/notifications'
import { tf } from '@/lib/i18n-shared'
import { sendWhatsAppText } from '@/lib/whatsapp/send'

const ar = (s: string | null | undefined) => s ?? ''

export type DigestSettings = {
  tenant_id: string
  emails: string[]
  whatsapp_numbers: string[]
  wa_template: string | null
  wa_template_lang: string
}

export function digestLines(items: Notice[]) {
  return items.map((n) => tf(ar, n.title, ...(n.args ?? [])) + (n.sub ? ` (${n.sub})` : ''))
}

/** إيميل عن طريق Resend لو المفتاح موجود */
async function sendEmail(to: string[], subject: string, html: string) {
  const key = process.env.RESEND_API_KEY
  if (!key || !to.length) return 'skipped'
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.NOTIFY_FROM || 'Maaradak <onboarding@resend.dev>', to, subject, html }),
  })
  if (!res.ok) throw new Error(`email ${res.status}: ${(await res.text()).slice(0, 200)}`)
  return 'sent'
}

/**
 * واتساب بيمنع الرسايل اللي المعرض بيبدأها برا نافذة الـ24 ساعة إلا بقالب (Template) متوافق عليه من Meta.
 * القالب لازم يكون فيه متغير واحد في النص {{1}} بيتحط فيه الملخص (من غير سطور جديدة، دي قيود Meta).
 */
async function sendWhatsAppTemplate(phoneNumberId: string, token: string, to: string, template: string, lang: string, text: string) {
  const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`, {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: { name: template, language: { code: lang }, components: [{ type: 'body', parameters: [{ type: 'text', text: text.replace(/\s*\n\s*/g, ' • ').slice(0, 1000) }] }] },
    }),
  })
  const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } }
  if (!res.ok) throw new Error(data.error?.message || `WhatsApp ${res.status}`)
}

export async function sendDigest(db: SupabaseClient, s: DigestSettings, tenantName: string) {
  const items = await loadNotices(db, s.tenant_id, () => true, null)
  if (!items.length) return { skipped: 'nothing to report' }
  const lines = digestLines(items)
  const subject = `ملخص ${tenantName} النهارده: ${items.length} تنبيه`
  const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;line-height:1.9;color:#111827">
<h2 style="margin:0 0 12px">${subject}</h2><ul>${lines.map((l) => `<li>${l.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]!)}</li>`).join('')}</ul>
<p style="color:#6b7280;font-size:13px">افتح السيستم علشان تشوف التفاصيل.</p></div>`
  const result: Record<string, string> = {}
  try {
    result.email = await sendEmail(s.emails, subject, html)
  } catch (e) {
    result.email = (e as Error).message
  }
  if (s.whatsapp_numbers.length) {
    const { data: wa } = await db.from('whatsapp_accounts').select('phone_number_id, access_token').eq('tenant_id', s.tenant_id).maybeSingle()
    for (const to of s.whatsapp_numbers) {
      try {
        if (!wa) throw new Error('WhatsApp not connected')
        const text = `${subject}: ${lines.join('\n')}`
        if (s.wa_template) await sendWhatsAppTemplate(wa.phone_number_id, wa.access_token, to, s.wa_template, s.wa_template_lang, text)
        else await sendWhatsAppText(wa.phone_number_id, wa.access_token, to, `${subject}\n\n${lines.map((l) => `• ${l}`).join('\n')}`)
        result[`wa:${to}`] = 'sent'
      } catch (e) {
        result[`wa:${to}`] = (e as Error).message
      }
    }
  }
  return result
}
