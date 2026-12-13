import { en } from './i18n-en'

export type Lang = 'ar' | 'en'

export function translate(lang: Lang, s: string | null | undefined): string {
  if (!s) return s ?? ''
  if (lang === 'ar') return s
  const direct = en[s]
  if (direct) return direct
  const i = s.indexOf(': ')
  if (i > 0) {
    const head = en[s.slice(0, i)]
    if (head) return `${head}: ${translate(lang, s.slice(i + 2))}`
  }
  return s
}

export type T = (s: string | null | undefined) => string

/** ترجمة كل قيم خريطة نصوص (للقوايم والاختيارات) */
export function tm<M extends Record<string, string>>(t: T, map: M): M {
  return Object.fromEntries(Object.entries(map).map(([k, v]) => [k, t(v)])) as M
}

/** نص فيه متغيرات: tf(t, 'كشف {0}', period) */
export function tf(t: T, s: string, ...args: (string | number | null | undefined)[]): string {
  return t(s).replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ''))
}
