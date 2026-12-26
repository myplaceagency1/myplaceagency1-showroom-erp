import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const PUBLIC_PATHS = ['/login', '/signup', '/forgot', '/mfa', '/auth', '/api/whatsapp/webhook', '/api/bulletin/refresh', '/api/notify/daily', '/manifest.webmanifest']

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    },
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const path = request.nextUrl.pathname
  const isPublic = path === '/' || PUBLIC_PATHS.some((p) => path.startsWith(p))

  if (!user && !isPublic) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    return NextResponse.redirect(url)
  }
  // الدخول بخطوتين شغال ولسه ما كتبش الكود: مفيش أي صفحة غير صفحة الكود (والبيانات نفسها مقفولة من قاعدة البيانات)
  if (user && !path.startsWith('/mfa') && !path.startsWith('/api') && !path.startsWith('/auth')) {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (aal?.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
      const url = request.nextUrl.clone()
      url.pathname = '/mfa'
      url.search = ''
      return NextResponse.redirect(url)
    }
  }
  // كلمة سر مؤقتة من المعرض: لازم الموظف يغيّرها الأول قبل أي صفحة تانية
  if (user?.user_metadata?.must_change_password && !isPublic && !path.startsWith('/account') && !path.startsWith('/api')) {
    const url = request.nextUrl.clone()
    url.pathname = '/account'
    url.search = '?force=1'
    return NextResponse.redirect(url)
  }
  if (user && (path === '/login' || path === '/signup')) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    url.search = ''
    return NextResponse.redirect(url)
  }
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
