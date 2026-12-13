// التوقيت المحلي للمعارض (مصر) — السيرفر شغال UTC فلازم نحوّل بنفسنا
export const TZ = 'Africa/Cairo'

const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

function parts(d: Date) {
  const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]))
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second }
}

function offsetMin(d: Date) {
  const p = parts(d)
  return (Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(d.getTime() / 1000) * 1000) / 60000
}

/** يوم وساعة بتوقيت مصر ← لحظة UTC */
export function localToUtc(day: string, time = '00:00'): Date {
  const naive = new Date(`${day}T${time}:00Z`)
  let d = new Date(naive.getTime() - offsetMin(naive) * 60000)
  const again = offsetMin(d)
  d = new Date(naive.getTime() - again * 60000)
  return d
}

const pad = (n: number) => String(n).padStart(2, '0')

/** لحظة ← يوم وساعة بتوقيت مصر */
export function utcToLocal(v: string | Date): { day: string; time: string } {
  const p = parts(new Date(v))
  return { day: `${p.y}-${pad(p.m)}-${pad(p.d)}`, time: `${pad(p.h)}:${pad(p.mi)}` }
}

export function todayLocal() {
  return utcToLocal(new Date()).day
}

export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** 0 = الأحد … 6 = السبت */
export function weekday(day: string) {
  return new Date(`${day}T00:00:00Z`).getUTCDay()
}

/** الأسبوع في مصر بيبدأ السبت */
export function weekStart(day: string) {
  return addDays(day, -((weekday(day) + 1) % 7))
}

export function monthStart(day: string) {
  return day.slice(0, 8) + '01'
}

export function addMonths(day: string, n: number) {
  const d = new Date(`${monthStart(day)}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().slice(0, 10)
}

export function isDay(v: string | undefined | null): v is string {
  return !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
}
