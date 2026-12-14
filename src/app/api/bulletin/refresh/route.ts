import { NextResponse } from 'next/server'
import { adminClient } from '@/lib/supabase/admin'
import { aiEnabled } from '@/lib/ai/client'
import { refreshBrandPrices, refreshNews } from '@/lib/ai/bulletin'

export const maxDuration = 300

/** بيشتغل كل يوم من Vercel Cron: 3 ماركات كل مرة (الأقدم تحديثًا)، والأخبار يوم الاتنين */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return new NextResponse('unauthorized', { status: 401 })
  const db = adminClient()
  if (!db || !aiEnabled()) return NextResponse.json({ skipped: 'missing ANTHROPIC_API_KEY or SUPABASE_SERVICE_ROLE_KEY' })
  const { data: brands } = await db
    .from('bulletin_brands')
    .select('id, name_en, name_ar')
    .eq('active', true)
    .order('refreshed_at', { ascending: true, nullsFirst: true })
    .limit(3)
  const out: Record<string, unknown> = {}
  for (const b of brands ?? []) {
    try {
      out[b.name_en] = await refreshBrandPrices(db, b)
    } catch (e) {
      out[b.name_en] = { error: (e as Error).message }
    }
  }
  if (new Date().getUTCDay() === 1) {
    try {
      out.news = await refreshNews(db)
    } catch (e) {
      out.news = { error: (e as Error).message }
    }
  }
  return NextResponse.json(out)
}
