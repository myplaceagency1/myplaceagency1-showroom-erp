import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Tone } from '@/lib/labels'

/** حساب إدارة المنصة: مالوش معرض، ومفيش صفحة من صفحات المعارض بتفتح بيه */
export const getPlatform = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: me } = await supabase.from('profiles').select('full_name, is_platform_admin').eq('id', user.id).single()
  if (!me?.is_platform_admin) redirect('/dashboard')
  return { supabase, user, name: String(me.full_name || user.email || '') }
})

export type SubState = 'trial' | 'trial_ended' | 'active' | 'due' | 'expired' | 'suspended' | 'cancelled'

export type Subscriber = {
  id: string; name: string; status: string; state: SubState; trial_ends_at: string | null; paid_until: string | null; created_at: string
  plan_id: string | null; plan: string | null; price: number | null; max_users: number | null; max_branches: number | null
  commercial_register: string | null; tax_card: string | null
  owner_name: string | null; owner_email: string | null; owner_phone: string | null; owner_is_admin: boolean
  contact_name: string | null; contact_phone: string | null; contact_email: string | null; city: string | null; notes: string | null
  users: number; branches: number; cars: number; sales_30d: number; last_activity: string | null
}

export const getSubscribers = cache(async (): Promise<Subscriber[]> => {
  const { supabase } = await getPlatform()
  const { data, error } = await supabase.rpc('platform_subscribers')
  if (error) throw new Error(error.message)
  return (data ?? []) as Subscriber[]
})

export const stateLabel: Record<SubState, string> = {
  trial: 'فترة تجريبية',
  trial_ended: 'التجربة خلصت',
  active: 'مشترك',
  due: 'مستحق الدفع',
  expired: 'متأخر ومقفول',
  suspended: 'موقوف',
  cancelled: 'ملغي',
}
export const stateTone: Record<SubState, Tone> = {
  trial: 'blue', trial_ended: 'amber', active: 'green', due: 'amber', expired: 'red', suspended: 'red', cancelled: 'gray',
}
export const methodLabel: Record<string, string> = { cash: 'نقدي', bank: 'تحويل بنكي', instapay: 'إنستاباي', wallet: 'محفظة موبايل', other: 'طريقة تانية' }

/** كام يوم فاضل على تاريخ (بالسالب لو عدّى) */
export const daysTo = (d: string) => Math.ceil((new Date(d.slice(0, 10)).getTime() - Date.parse(new Date().toISOString().slice(0, 10))) / 864e5)

export const waLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '').replace(/^0(?=1)/, '20')}`
