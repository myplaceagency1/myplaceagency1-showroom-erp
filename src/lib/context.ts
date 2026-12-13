import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type Role = 'owner' | 'manager' | 'accountant' | 'sales' | 'viewer'

type Membership = { tenant_id: string; role: Role; tenants: { name: string } | null }

export const getContext = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data } = await supabase
    .from('memberships')
    .select('tenant_id, role, tenants(name)')
    .eq('user_id', user.id)
    .eq('is_active', true)
  const memberships = (data ?? []) as unknown as Membership[]
  if (!memberships.length) redirect('/onboarding')

  const wanted = (await cookies()).get('tid')?.value
  const current = memberships.find((m) => m.tenant_id === wanted) ?? memberships[0]

  return {
    supabase,
    user,
    tenantId: current.tenant_id,
    tenantName: current.tenants?.name ?? '',
    role: current.role,
    memberships,
  }
})

export const can = {
  post: (r: Role) => r === 'owner' || r === 'manager' || r === 'accountant',
  operate: (r: Role) => r !== 'viewer',
  admin: (r: Role) => r === 'owner' || r === 'manager',
  owner: (r: Role) => r === 'owner',
}
