'use server'

import { redirect } from 'next/navigation'
import { cookies, headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { flash, str } from '@/lib/form'

export async function login(fd: FormData) {
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: str(fd, 'email') ?? '',
    password: (fd.get('password') as string) ?? '',
  })
  if (error) flash('/login', 'error', 'الإيميل أو كلمة السر غلط')
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (aal?.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') redirect('/mfa')
  redirect('/dashboard')
}

// الخطوة التانية: الكود من التطبيق
export async function verifyMfa(fd: FormData) {
  const supabase = await createClient()
  const code = String(fd.get('code') ?? '').replace(/\D/g, '')
  const { data: f } = await supabase.auth.mfa.listFactors()
  const factor = f?.totp?.find((x) => x.status === 'verified')
  if (!factor) redirect('/dashboard')
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
  if (error) flash('/mfa', 'error', 'الكود غلط أو خلص وقته. اكتب الكود اللي ظاهر دلوقتي.')
  redirect('/dashboard')
}

export async function signup(fd: FormData) {
  const supabase = await createClient()
  const origin = (await headers()).get('origin') ?? ''
  const password = (fd.get('password') as string) ?? ''
  if (password.length < 8) flash('/signup', 'error', 'كلمة السر لازم تكون 8 حروف على الأقل')
  // بنقبل الأرقام العربي، وبنخزن أرقام إنجليزي بس
  const phone = (str(fd, 'phone') ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[\s\-()]/g, '')
  if (!/^\+?\d{8,15}$/.test(phone)) flash('/signup', 'error', 'اكتب رقم موبايل صحيح')
  const { data, error } = await supabase.auth.signUp({
    email: str(fd, 'email') ?? '',
    password,
    options: {
      data: { full_name: str(fd, 'full_name') ?? '', phone },
      emailRedirectTo: `${origin}/auth/confirm`,
    },
  })
  if (error) flash('/signup', 'error', error.message)
  if (!data.session) flash('/login', 'ok', 'بعتنالك رسالة تأكيد على الإيميل، افتحها وبعدين سجل دخول')
  redirect('/onboarding')
}

// نسيت كلمة السر: نفس الرد سواء الإيميل متسجل أو لأ، عشان محدش يعرف مين عنده حساب
export async function requestReset(fd: FormData) {
  const supabase = await createClient()
  const origin = (await headers()).get('origin') ?? ''
  ;(await cookies()).set('pw_reset', '1', { path: '/', maxAge: 3600, httpOnly: true, sameSite: 'lax' })
  const { error } = await supabase.auth.resetPasswordForEmail(str(fd, 'email') ?? '', { redirectTo: `${origin}/auth/confirm` })
  if (error?.status === 429) flash('/forgot', 'error', 'طلبت كذا مرة ورا بعض. استنى شوية وجرّب تاني.')
  flash('/forgot', 'ok', 'لو الإيميل ده متسجل عندنا، هتوصلك رسالة فيها رابط لتغيير كلمة السر. افتحه من نفس الجهاز والمتصفح.')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
