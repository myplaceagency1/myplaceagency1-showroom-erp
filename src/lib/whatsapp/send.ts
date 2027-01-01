import 'server-only'

const GRAPH = 'https://graph.facebook.com/v21.0'

/** إرسال رسالة نصية من رقم المعرض للعميل عن طريق Meta Cloud API */
export async function sendWhatsAppText(phoneNumberId: string, token: string, to: string, body: string) {
  const res = await fetch(`${GRAPH}/${encodeURIComponent(phoneNumberId)}/messages`, {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: false, body: body.slice(0, 4000) } }),
  })
  const data = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } }
  if (!res.ok) throw new Error(data.error?.message || `WhatsApp send failed (${res.status})`)
  return data.messages?.[0]?.id ?? null
}
