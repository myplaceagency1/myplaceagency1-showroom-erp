import { getT } from '@/lib/i18n'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { Field, Flash, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { flash, str, dbError } from '@/lib/form'

async function createShowroom(fd: FormData) {
  'use server'
  const supabase = await createClient()
  const name = str(fd, 'name')
  if (!name) flash('/onboarding', 'error', 'اكتب اسم المعرض')
  const { data, error } = await supabase.rpc('create_showroom', {
    p_name: name,
    p_branch_name: str(fd, 'branch') ?? 'الفرع الرئيسي',
  })
  if (error) flash('/onboarding', 'error', dbError(error))
  ;(await cookies()).set('tid', data as string, { path: '/', maxAge: 60 * 60 * 24 * 365 })
  redirect('/dashboard')
}

export default async function Onboarding({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: me } = await supabase.from('profiles').select('is_platform_admin').eq('id', user.id).single()
  if (me?.is_platform_admin) redirect('/platform')
  const { count } = await supabase.from('memberships').select('*', { count: 'exact', head: true }).eq('user_id', user.id)
  const hasShowroom = (count ?? 0) > 0

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-6">
        <h1 className="text-xl font-bold">{t('أهلًا بيك')}</h1>
        <p className="mt-1 text-sm text-gray-500">
          {t('اعمل معرضك الأول، وهيتعمل معاه الفرع الرئيسي ودليل الحسابات والخزنة الرئيسية تلقائيًا. لو حد ضافك على معرض موجود، هتلاقيه في لوحة التحكم.')}
        </p>
        <div className="mt-5">
          <Flash sp={sp} />
          <form action={createShowroom} className="space-y-4">
            <Field label={t('اسم المعرض')}>
              <input name="name" required className={inputCls} />
            </Field>
            <Field label={t('اسم الفرع الرئيسي')}>
              <input name="branch" defaultValue={t('الفرع الرئيسي')} className={inputCls} />
            </Field>
            <SubmitButton className="w-full">{t('إنشاء المعرض')}</SubmitButton>
          </form>
          {hasShowroom && (
            <a href="/dashboard" className="mt-4 block text-center text-sm font-semibold text-brand-700">
              {t('رجوع للوحة التحكم')}
            </a>
          )}
        </div>
      </div>
    </main>
  )
}
