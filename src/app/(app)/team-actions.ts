'use server'

import { revalidatePath } from 'next/cache'
import { getContext } from '@/lib/context'
import { dbError, flash, str } from '@/lib/form'

export async function addTask(fd: FormData) {
  const { supabase, tenantId, user } = await getContext()
  const title = str(fd, 'title')
  if (!title) flash('/tasks', 'error', 'اكتب عنوان المهمة')
  const { error } = await supabase.from('tasks').insert({ tenant_id: tenantId, title, details: str(fd, 'details'), assignee: str(fd, 'assignee') ?? user.id, due_date: str(fd, 'due_date') })
  if (error) flash('/tasks', 'error', dbError(error))
  flash('/tasks', 'ok', 'المهمة اتضافت')
}

export async function setTaskStatus(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase.from('tasks').update({ status: str(fd, 'status') }).eq('id', str(fd, 'id')!).eq('tenant_id', tenantId)
  if (error) flash('/tasks', 'error', dbError(error))
  revalidatePath('/tasks')
}

export async function punch() {
  const { supabase, tenantId } = await getContext()
  const { data, error } = await supabase.rpc('punch', { p_tenant: tenantId })
  if (error) flash('/attendance', 'error', dbError(error))
  flash('/attendance', 'ok', data === 'in' ? 'اتسجل الحضور' : 'اتسجل الانصراف')
}

export async function requestLeave(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const from = str(fd, 'from_date')
  const to = str(fd, 'to_date')
  if (!from || !to || to < from) flash('/leave', 'error', 'اختار تاريخ البداية والنهاية صح')
  const { error } = await supabase.from('leave_requests').insert({ tenant_id: tenantId, kind: str(fd, 'kind') ?? 'annual', from_date: from, to_date: to, reason: str(fd, 'reason') })
  if (error) flash('/leave', 'error', dbError(error))
  flash('/leave', 'ok', 'الطلب اتبعت')
}

export async function decideLeave(fd: FormData) {
  const { supabase } = await getContext()
  const { error } = await supabase.rpc('decide_leave', { p_id: str(fd, 'id'), p_status: str(fd, 'status'), p_note: str(fd, 'note') })
  if (error) flash('/leave', 'error', dbError(error))
  flash('/leave', 'ok', 'اتحفظ القرار')
}

export async function sendMessage(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const body = str(fd, 'body')
  if (!body) return
  const { error } = await supabase.from('team_messages').insert({ tenant_id: tenantId, body: body.slice(0, 1000) })
  if (error) flash('/chat', 'error', dbError(error))
  revalidatePath('/chat')
}
