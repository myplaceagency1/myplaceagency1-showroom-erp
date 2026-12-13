const money = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 0 })
// تاريخ بالأرقام بيتقري في العربي والإنجليزي
const dateFmt = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit' })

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
