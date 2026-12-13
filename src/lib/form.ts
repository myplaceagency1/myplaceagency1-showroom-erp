import { redirect } from 'next/navigation'

/** يرجع للصفحة برسالة خطأ أو نجاح تظهر فوق */
export function flash(path: string, kind: 'error' | 'ok', msg: string): never {
  const sep = path.includes('?') ? '&' : '?'
  redirect(`${path}${sep}${kind}=${encodeURIComponent(msg)}`)
}

export function str(fd: FormData, key: string): string | null {
  const v = fd.get(key)
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t === '' ? null : t
}

export function num(fd: FormData, key: string): number | null {
  const v = str(fd, key)
  if (v === null) return null
  const n = Number(v.replace(/,/g, ''))
  return Number.isFinite(n) ? n : null
}

export function bool(fd: FormData, key: string): boolean {
  return fd.get(key) === 'on' || fd.get(key) === 'true'
}

/** رسالة الخطأ من قاعدة البيانات بتيجي بالعربي من دوال الترحيل */
export function dbError(e: { message?: string } | null | undefined, fallback = 'حصل خطأ'): string {
  const m = e?.message ?? fallback
  if (m.includes('row-level security')) return 'مش مسموح لك بالعملية دي'
  if (m.includes('cars_vin_in_stock')) return 'فيه عربية في المخزون بنفس رقم الشاسيه'
  if (m.includes('duplicate key')) return 'البيان ده متسجل قبل كده'
  return m
}
