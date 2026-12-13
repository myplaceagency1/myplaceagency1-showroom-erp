import type { SupabaseClient } from '@supabase/supabase-js'

export type Party = { id: string; name: string; phone: string | null }
export type Box = { id: string; name: string; kind: string }

export async function listParties(sb: SupabaseClient, tenantId: string, flag?: string): Promise<Party[]> {
  let q = sb.from('parties').select('id, name, phone').eq('tenant_id', tenantId).order('name')
  if (flag) q = q.eq(flag, true)
  const { data } = await q
  return (data ?? []) as Party[]
}

export async function listBoxes(sb: SupabaseClient, tenantId: string): Promise<Box[]> {
  const { data } = await sb
    .from('cash_boxes')
    .select('id, name, kind')
    .eq('tenant_id', tenantId)
    .eq('is_active', true)
    .order('name')
  return (data ?? []) as Box[]
}

export async function listBranches(sb: SupabaseClient, tenantId: string) {
  const { data } = await sb.from('branches').select('id, name').eq('tenant_id', tenantId).eq('is_active', true).order('created_at')
  return (data ?? []) as { id: string; name: string }[]
}
