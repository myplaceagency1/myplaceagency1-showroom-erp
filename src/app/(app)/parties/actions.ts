'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { getContext } from '@/lib/context'
import { bool, dbError, flash, str } from '@/lib/form'
import { partyFlags } from '@/lib/labels'

function partyFromForm(fd: FormData) {
  const row: Record<string, unknown> = {
    name: str(fd, 'name'),
    phone: str(fd, 'phone'),
    alt_phone: str(fd, 'alt_phone'),
    email: str(fd, 'email'),
    address: str(fd, 'address'),
    national_id: str(fd, 'national_id'),
    commercial_register: str(fd, 'commercial_register'),
    notes: str(fd, 'notes'),
  }
  for (const [k] of partyFlags) row[k] = bool(fd, k)
  return row
}

export async function createParty(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const row = partyFromForm(fd)
  if (!row.name) flash('/parties/new', 'error', 'اكتب الاسم')
  if (!partyFlags.some(([k]) => row[k])) flash('/parties/new', 'error', 'اختار صفة واحدة على الأقل للطرف')
  const { data, error } = await supabase
    .from('parties')
    .insert({ ...row, tenant_id: tenantId })
    .select('id')
    .single()
  if (error) flash('/parties/new', 'error', dbError(error))
  const back = str(fd, 'back')
  redirect(back ? `${back}${back.includes('?') ? '&' : '?'}${row.is_financier && !row.is_customer ? 'financier' : 'party'}=${data.id}` : `/parties/${data.id}?ok=${encodeURIComponent('اتسجل الطرف')}`)
}

export async function updateParty(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'id')!
  const { error } = await supabase.from('parties').update(partyFromForm(fd)).eq('id', id)
  if (error) flash(`/parties/${id}`, 'error', dbError(error))
  revalidatePath(`/parties/${id}`)
  flash(`/parties/${id}`, 'ok', 'اتحفظت التعديلات')
}
