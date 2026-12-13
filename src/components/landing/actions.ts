'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

const s = (fd: FormData, k: string, max: number) => {
  const v = fd.get(k)
  if (typeof v !== 'string') return null
  const t = v.trim().slice(0, max)
  return t || null
}

export async function requestDemo(fd: FormData) {
  // حقل مخفي: لو اتملى يبقى روبوت
  if (s(fd, 'website', 50)) redirect('/?demo=ok#demo')
  const name = s(fd, 'name', 100)
  const phone = s(fd, 'phone', 30)
  if (!name || name.length < 2 || !phone || phone.replace(/\D/g, '').length < 6) redirect('/?demo=missing#demo')
  const supabase = await createClient()
  const { error } = await supabase.from('demo_requests').insert({
    name,
    phone,
    showroom_name: s(fd, 'showroom_name', 120),
    email: s(fd, 'email', 200),
    city: s(fd, 'city', 80),
    cars_count: s(fd, 'cars_count', 30),
    message: s(fd, 'message', 2000),
  })
  redirect(error ? '/?demo=error#demo' : '/?demo=ok#demo')
}
