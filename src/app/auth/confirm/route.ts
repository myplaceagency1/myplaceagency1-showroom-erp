import { type EmailOtpType } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const url = new URL(request.url)
  const token_hash = url.searchParams.get('token_hash')
  const type = url.searchParams.get('type') as EmailOtpType | null
  const code = url.searchParams.get('code')
  const supabase = await createClient()

  let ok = false
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error
  } else if (token_hash && type) {
    ok = !(await supabase.auth.verifyOtp({ type, token_hash })).error
  }
  const reset = ok && (type === 'recovery' || request.cookies.get('pw_reset')?.value === '1')
  let account = '/account'
  if (reset) {
    const { data } = await supabase.from('profiles').select('is_platform_admin').eq('id', (await supabase.auth.getUser()).data.user?.id ?? '').single()
    if (data?.is_platform_admin) account = '/platform/account'
  }
  const res = NextResponse.redirect(new URL(reset ? account + '?reset=1' : ok ? '/onboarding' : '/login?error=' + encodeURIComponent('رابط التأكيد غير صالح'), url.origin))
  if (reset) res.cookies.delete('pw_reset')
  return res
}
