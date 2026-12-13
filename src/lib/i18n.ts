import { cache } from 'react'
import { cookies } from 'next/headers'
import { translate, tm, tf, type Lang } from './i18n-shared'

export type { Lang }
export { translate, tm, tf }

// الإنجليزي هو اللغة الأساسية، والعربي بيتفعل لما المستخدم يختاره
export const getLang = cache(async (): Promise<Lang> => ((await cookies()).get('lang')?.value === 'ar' ? 'ar' : 'en'))

import type { T } from './i18n-shared'
export type { T }

export const getT = cache(async (): Promise<T> => {
  const lang = await getLang()
  return (s) => translate(lang, s)
})

