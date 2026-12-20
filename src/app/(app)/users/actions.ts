'use server'

import { redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { dbError, flash, str } from '@/lib/form'
import { actionLabel, moduleLabel } from '@/lib/labels'

export async function createEmployee(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const { data, error } = await supabase.rpc('create_employee', {
    p_tenant: tenantId,
    p_email: str(fd, 'email'),
    p_password: (fd.get('password') as string) ?? '',
    p_full_name: str(fd, 'full_name'),
    p_role: str(fd, 'role_id'),
    p_branch: str(fd, 'branch_id'),
    p_title: str(fd, 'title'),
    p_department: str(fd, 'department'),
    p_phone: str(fd, 'phone'),
    p_username: str(fd, 'username'),
    p_manager: str(fd, 'manager_user_id'),
  })
  if (error) flash('/users', 'error', dbError(error))
  redirect(`/users/${data}?ok=${encodeURIComponent('اتعمل حساب الموظف، ويقدر يدخل بالإيميل وكلمة السر دلوقتي')}`)
}

export async function addExisting(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase.rpc('add_member_by_email', {
    p_tenant: tenantId,
    p_email: str(fd, 'email'),
    p_role: str(fd, 'role_id'),
    p_branch: str(fd, 'branch_id'),
    p_title: str(fd, 'title'),
  })
  if (error) flash('/users', 'error', dbError(error))
  flash('/users', 'ok', 'اتضاف الموظف للمعرض')
}

export async function updateEmployee(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const uid = str(fd, 'user_id')!
  const { error } = await supabase.rpc('update_employee', {
    p_tenant: tenantId,
    p_user: uid,
    p_role: str(fd, 'role_id'),
    p_status: str(fd, 'status') ?? 'active',
    p_branch: str(fd, 'branch_id'),
    p_title: str(fd, 'title'),
    p_department: str(fd, 'department'),
    p_manager: str(fd, 'manager_user_id'),
    p_full_name: str(fd, 'full_name'),
    p_phone: str(fd, 'phone'),
    p_username: str(fd, 'username'),
  })
  if (error) flash(`/users/${uid}`, 'error', dbError(error))
  flash(`/users/${uid}`, 'ok', 'اتحفظت بيانات الموظف')
}

export async function resetPassword(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const uid = str(fd, 'user_id')!
  const { error } = await supabase.rpc('reset_employee_password', {
    p_tenant: tenantId,
    p_user: uid,
    p_password: (fd.get('password') as string) ?? '',
  })
  if (error) flash(`/users/${uid}`, 'error', dbError(error))
  flash(`/users/${uid}`, 'ok', 'اتغيرت كلمة السر')
}

export async function saveRole(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'role_id')!
  const perms: Record<string, string[]> = {}
  for (const m of Object.keys(moduleLabel)) {
    const acts = Object.keys(actionLabel).filter((a) => fd.get(`${m}.${a}`) === 'on')
    if (acts.length) perms[m] = acts.includes('view') ? acts : ['view', ...acts]
  }
  // يشوف عملاء الكل في إدارة العملاء (من غيرها بيشوف العملاء المحتملين بتوعه بس)
  if (fd.get('crm.all') === 'on') perms.crm = [...(perms.crm ?? ['view']), 'all']
  const { error } = await supabase
    .from('roles')
    .update({ permissions: perms, name_ar: str(fd, 'name_ar'), name_en: str(fd, 'name_en') })
    .eq('id', id)
  if (error) flash(`/users/roles?role=${id}`, 'error', dbError(error))
  flash(`/users/roles?role=${id}`, 'ok', 'اتحفظت صلاحيات الدور')
}

export async function createRole(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const { data: tpl } = await supabase.from('roles').select('permissions').eq('id', str(fd, 'copy_from')).maybeSingle()
  const { data, error } = await supabase
    .from('roles')
    .insert({
      tenant_id: tenantId,
      key: `custom_${Date.now().toString(36)}`,
      name_ar: str(fd, 'name_ar'),
      name_en: str(fd, 'name_en') ?? str(fd, 'name_ar'),
      permissions: tpl?.permissions ?? {},
    })
    .select('id')
    .single()
  if (error) flash('/users/roles', 'error', dbError(error))
  redirect(`/users/roles?role=${data.id}&ok=${encodeURIComponent('اتعمل الدور، عدّل صلاحياته')}`)
}

export async function deleteRole(fd: FormData) {
  const { supabase } = await getContext()
  const { error } = await supabase.from('roles').delete().eq('id', str(fd, 'role_id'))
  if (error) flash('/users/roles', 'error', error.message.includes('foreign key') ? 'فيه موظفين على الدور ده، غيّر دورهم الأول' : dbError(error))
  flash('/users/roles', 'ok', 'اتحذف الدور')
}
