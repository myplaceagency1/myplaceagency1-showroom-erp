import { NextResponse } from 'next/server'
import { adminClient } from '@/lib/supabase/admin'
import { sendDigest } from '@/lib/digest'

export const maxDuration = 120

/** Vercel Cron كل يوم الصبح: ملخص التنبيهات لكل معرض مفعّل الملخص اليومي */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return new NextResponse('unauthorized', { status: 401 })
  const db = adminClient()
  if (!db) return NextResponse.json({ skipped: 'missing SUPABASE_SERVICE_ROLE_KEY' })
  const since = new Date(Date.now() - 20 * 3600e3).toISOString()
  const { data: rows } = await db
    .from('notify_settings')
    .select('tenant_id, emails, whatsapp_numbers, wa_template, wa_template_lang, last_sent_at, tenants(name)')
    .eq('daily_digest', true)
    .or(`last_sent_at.is.null,last_sent_at.lt.${since}`)
  const out: Record<string, unknown> = {}
  for (const r of rows ?? []) {
    const name = (r.tenants as unknown as { name: string } | null)?.name ?? ''
    try {
      out[r.tenant_id] = await sendDigest(db, r, name)
      await db.from('notify_settings').update({ last_sent_at: new Date().toISOString() }).eq('tenant_id', r.tenant_id)
    } catch (e) {
      out[r.tenant_id] = { error: (e as Error).message }
    }
  }
  return NextResponse.json(out)
}
