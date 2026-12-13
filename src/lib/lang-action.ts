'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'

export async function setLang(fd: FormData) {
  const lang = fd.get('lang') === 'en' ? 'en' : 'ar'
  ;(await cookies()).set('lang', lang, { path: '/', maxAge: 60 * 60 * 24 * 365 })
  revalidatePath('/', 'layout')
}
