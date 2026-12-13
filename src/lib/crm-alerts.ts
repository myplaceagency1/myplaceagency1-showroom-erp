export type Alert = { kind: 'new_uncontacted' | 'stale_interested' | 'many_overdue'; lead_id: string | null; lead_name: string | null; user_id: string | null; user_name: string | null; since: string; n: number | null }
export type TargetRow = { user_id: string; full_name: string; calls_target: number; calls_done: number; visits_target: number; visits_done: number; won_target: number; won_done: number }

export const alertLabel: Record<Alert['kind'], string> = {
  new_uncontacted: 'عميل جديد ماحدش كلمه',
  stale_interested: 'عميل مهتم ماحدش كلمه من فترة',
  many_overdue: 'متابعات متأخرة كتير',
}

/** "من 3 ساعات" / "من يومين" */
export function ago(iso: string, t: (s: string) => string) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000))
  if (m < 60) return `${m} ${t('دقيقة')}`
  if (m < 1440) return `${Math.round(m / 60)} ${t('ساعة')}`
  return `${Math.round(m / 1440)} ${t('يوم')}`
}
