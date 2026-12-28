/** حساب جدول الأقساط في المتصفح. قاعدة البيانات بتعيد نفس الحساب وبترفض أي فرق. */
export type Row = { due: string; amount: number }
export type InstallmentRow = {
  installment_id: string
  sale_id: string
  seq: number
  due_date: string
  amount: number
  paid: number
  remaining: number
  customer_id: string
  customer_name: string
  customer_phone: string | null
  car: string
  cheque: string | null
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export const intervals: Record<string, string> = { '1': 'كل شهر', '2': 'كل شهرين', '3': 'كل 3 شهور', '6': 'كل 6 شهور', '12': 'كل سنة' }

/** نفس اليوم بعد n شهر، وآخر الشهر يفضل آخر الشهر (31 يناير ← 28 فبراير) */
export function plusMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}

export function flatMarkup(principal: number, rate: number, count: number, interval: number) {
  return r2((principal * rate * count * interval) / 1200)
}

export function buildRows(total: number, count: number, first: string, interval: number): Row[] {
  if (!(total > 0) || !Number.isInteger(count) || count < 1 || count > 120 || !/^\d{4}-\d{2}-\d{2}$/.test(first)) return []
  const base = r2(total / count)
  return Array.from({ length: count }, (_, i) => ({
    due: plusMonths(first, i * interval),
    amount: i === count - 1 ? r2(total - base * (count - 1)) : base,
  }))
}

export const sumRows = (rows: Row[]) => r2(rows.reduce((a, x) => a + (Number(x.amount) || 0), 0))

export function rowState(r: Pick<InstallmentRow, 'remaining' | 'paid' | 'due_date' | 'cheque'>, today: string): { label: string; tone: 'green' | 'red' | 'amber' | 'blue' | 'gray' } {
  if (Number(r.remaining) <= 0) return { label: 'مدفوع', tone: 'green' }
  if (r.cheque) return { label: 'شيك تحت التحصيل', tone: 'blue' }
  if (r.due_date < today) return { label: 'متأخر', tone: 'red' }
  if (r.due_date === today) return { label: 'مستحق النهارده', tone: 'amber' }
  return Number(r.paid) > 0 ? { label: 'مدفوع جزء', tone: 'amber' } : { label: 'لسه ميعاده', tone: 'gray' }
}
