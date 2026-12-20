'use server'

import { createClient } from '@/lib/supabase/server'

// تشغيل الدخول بخطوتين: نبدأ إعداد جديد (ونمسح أي إعداد قديم ما كملش)
export async function startMfa(): Promise<{ id?: string; qr?: string; secret?: string; error?: string }> {
  const supabase = await createClient()
  const { data: list } = await supabase.auth.mfa.listFactors()
  for (const f of list?.all ?? []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'موبايل ' + new Date().toISOString().slice(0, 10) })
  if (error || !data) return { error: error?.message ?? 'حصلت مشكلة' }
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }
}

export async function confirmMfa(factorId: string, code: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\D/g, '') })
  return error ? { error: 'الكود غلط أو خلص وقته. اكتب الكود اللي ظاهر دلوقتي.' } : {}
}

export async function cancelMfa(factorId: string) {
  const supabase = await createClient()
  await supabase.auth.mfa.unenroll({ factorId })
}

export async function turnOffMfa(): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data } = await supabase.auth.mfa.listFactors()
  for (const f of data?.totp ?? []) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id })
    if (error) return { error: error.message }
  }
  await supabase.auth.refreshSession()
  return {}
}
