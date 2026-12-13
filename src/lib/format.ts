const money = new Intl.NumberFormat('ar-EG-u-nu-latn', { maximumFractionDigits: 2, minimumFractionDigits: 0 })
const dateFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { year: 'numeric', month: 'short', day: 'numeric' })

export function fmtMoney(v: number | string | null | undefined) {
  const n = Number(v ?? 0)
  return money.format(n)
}

export function fmtDate(v: string | null | undefined) {
  if (!v) return '—'
  return dateFmt.format(new Date(v))
}

export function today() {
  return new Date().toISOString().slice(0, 10)
}
