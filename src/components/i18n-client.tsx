'use client'

import { createContext, useContext } from 'react'
import { translate, type Lang } from '@/lib/i18n-shared'

const LangContext = createContext<Lang>('ar')

export function I18nProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>
}

export function useT() {
  const lang = useContext(LangContext)
  return (s: string | null | undefined) => translate(lang, s)
}

export function useLang() {
  return useContext(LangContext)
}
