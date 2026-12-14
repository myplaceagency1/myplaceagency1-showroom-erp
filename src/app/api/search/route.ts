import { NextResponse } from 'next/server'
import { getContext } from '@/lib/context'

/** بحث سريع لشاشة Ctrl+K: عربيات وعملاء وعملاء محتملين وبيعات */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get('q') ?? ''
  // نشيل أي حروف ممكن تكسر فلتر PostgREST
  const q = raw.replace(/[,()*%\\]/g, ' ').trim().slice(0, 60)
  if (q.length < 2) return NextResponse.json({ results: [] })
  const { supabase, tenantId, allow } = await getContext()
  const like = `*${q}*`
  const [cars, parties, leads] = await Promise.all([
    allow('cars')
      ? supabase
          .from('cars')
          .select('id, make, model, model_year, vin, plate_no, status')
          .eq('tenant_id', tenantId)
          .or(`make.ilike.${like},model.ilike.${like},vin.ilike.${like},plate_no.ilike.${like}`)
          .limit(6)
      : Promise.resolve({ data: [] }),
    allow('parties')
      ? supabase.from('parties').select('id, name, phone').eq('tenant_id', tenantId).or(`name.ilike.${like},phone.ilike.${like}`).limit(6)
      : Promise.resolve({ data: [] }),
    allow('crm')
      ? supabase.from('leads').select('id, name, phone, stage').eq('tenant_id', tenantId).or(`name.ilike.${like},phone.ilike.${like}`).limit(6)
      : Promise.resolve({ data: [] }),
  ])
  type R = { kind: 'car' | 'party' | 'lead'; href: string; title: string; sub: string }
  const results: R[] = [
    ...((cars.data ?? []) as { id: string; make: string; model: string; model_year: number | null; vin: string | null; plate_no: string | null }[]).map((c) => ({
      kind: 'car' as const,
      href: `/cars/${c.id}`,
      title: `${c.make} ${c.model} ${c.model_year ?? ''}`.trim(),
      sub: c.plate_no || c.vin || '',
    })),
    ...((parties.data ?? []) as { id: string; name: string; phone: string | null }[]).map((p) => ({ kind: 'party' as const, href: `/parties/${p.id}`, title: p.name, sub: p.phone ?? '' })),
    ...((leads.data ?? []) as { id: string; name: string; phone: string | null }[]).map((l) => ({ kind: 'lead' as const, href: `/crm/${l.id}`, title: l.name, sub: l.phone ?? '' })),
  ]
  return NextResponse.json({ results })
}
