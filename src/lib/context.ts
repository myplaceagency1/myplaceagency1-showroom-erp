import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type Module =
  | 'dashboard' | 'cars' | 'purchases' | 'expenses' | 'reservations' | 'sales' | 'crm' | 'parties'
  | 'payments' | 'settlements' | 'cash_boxes' | 'accounting' | 'reports' | 'settings' | 'users' | 'payroll' | 'calendar'
export type Action = 'view' | 'create' | 'edit' | 'delete' | 'post'
export type Perms = Partial<Record<Module, Action[]>>
export type Role = 'owner' | 'manager' | 'accountant' | 'sales' | 'viewer'

type Membership = {
  tenant_id: string
  status: string
  role: { key: string; name_ar: string; name_en: string; permissions: Perms } | null
  tenants: { name: string } | null
}

export const getContext = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const membershipsQuery = supabase
    .from('memberships')
    .select('tenant_id, status, role:roles!memberships_tenant_id_role_id_fkey(key, name_ar, name_en, permissions), tenants(name)')
    .eq('user_id', user.id)
    .eq('status', 'active')
  const [{ data }, { data: me }] = await Promise.all([
    membershipsQuery,
    supabase.from('profiles').select('is_platform_admin').eq('id', user.id).single(),
  ])
  // حساب إدارة المنصة مالوش دعوة بشاشات المعارض
  if (me?.is_platform_admin) redirect('/platform')
  const memberships = (data ?? []) as unknown as Membership[]
  if (!memberships.length) redirect('/onboarding')

  const wanted = (await cookies()).get('tid')?.value
  const current = memberships.find((m) => m.tenant_id === wanted) ?? memberships[0]
  const roleKey = current.role?.key ?? ''
  const perms: Perms = current.role?.permissions ?? {}
  const allow = (module: Module, action: Action = 'view') =>
    roleKey === 'owner' || Boolean(perms[module]?.includes(action))

  // توافق مع الشاشات القديمة لحد ما تتحول للصلاحيات التفصيلية
  const role: Role =
    roleKey === 'owner' ? 'owner'
    : roleKey === 'general_manager' ? 'manager'
    : allow('payments', 'post') ? 'accountant'
    : allow('sales', 'create') || allow('cars', 'edit') ? 'sales'
    : 'viewer'

  return {
    supabase,
    user,
    tenantId: current.tenant_id,
    tenantName: current.tenants?.name ?? '',
    roleKey,
    roleName: current.role,
    perms,
    allow,
    role,
    memberships,
  }
})

export const can = {
  post: (r: Role) => r === 'owner' || r === 'manager' || r === 'accountant',
  operate: (r: Role) => r !== 'viewer',
  admin: (r: Role) => r === 'owner' || r === 'manager',
  owner: (r: Role) => r === 'owner',
}
