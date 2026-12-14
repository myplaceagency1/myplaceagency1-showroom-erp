import { NextResponse } from 'next/server'
import { getContext } from '@/lib/context'
import { getT } from '@/lib/i18n'
import { tf } from '@/lib/i18n-shared'
import { loadNotices } from '@/lib/notifications'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { supabase, tenantId, allow, user } = await getContext()
  const t = await getT()
  const items = await loadNotices(supabase, tenantId, allow, user.id)
  return NextResponse.json({
    items: items.map((n) => ({ ...n, title: tf(t, n.title, ...(n.args ?? [])) })),
  })
}
