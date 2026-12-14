'use server'

import { getContext } from '@/lib/context'
import { dbError } from '@/lib/form'

export type EntryIn = { key: string; date: string; description: string; lines: { code: string; debit: number; credit: number; party?: string; memo?: string }[] }

/** بيرحّل كل قيد لوحده، ويرجع نتيجة كل واحد */
export async function postEntries(entries: EntryIn[], opening: boolean): Promise<{ key: string; ok: boolean; message: string }[]> {
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('accounting', 'create')) return entries.map((e) => ({ key: e.key, ok: false, message: 'مش مسموح لك تسجل قيود' }))
  const out: { key: string; ok: boolean; message: string }[] = []
  for (const e of entries.slice(0, 300)) {
    const { error } = await supabase.rpc('post_manual_entry', {
      p_tenant: tenantId,
      p_date: /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : null,
      p_description: e.description.slice(0, 300),
      p_lines: e.lines.slice(0, 200),
      p_source: opening ? 'opening' : 'manual',
    })
    out.push({ key: e.key, ok: !error, message: error ? dbError(error) : 'اترحّل' })
  }
  return out
}
