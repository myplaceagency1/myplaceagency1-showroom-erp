'use server'

import { getContext } from '@/lib/context'
import { dbError, flash, num, str } from '@/lib/form'

export async function closeYear(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase.rpc('close_year', { p_tenant: tenantId, p_year: num(fd, 'year') })
  if (error) flash('/accounting/balance-sheet', 'error', dbError(error))
  flash('/accounting/balance-sheet', 'ok', 'السنة اتقفلت')
}

export async function reopenYear() {
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase.rpc('reopen_year', { p_tenant: tenantId })
  if (error) flash('/accounting/balance-sheet', 'error', dbError(error))
  flash('/accounting/balance-sheet', 'ok', 'آخر سنة اتفتحت')
}

export async function addAsset(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase.rpc('add_fixed_asset', {
    p_tenant: tenantId,
    p_name: str(fd, 'name'),
    p_cost: num(fd, 'cost'),
    p_salvage: num(fd, 'salvage') ?? 0,
    p_months: num(fd, 'months'),
    p_date: str(fd, 'date'),
    p_box: str(fd, 'cash_box_id'),
  })
  if (error) flash('/accounting/assets', 'error', dbError(error))
  flash('/accounting/assets', 'ok', 'الأصل اتسجل بقيده')
}

export async function runDepreciation(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const month = str(fd, 'month') // YYYY-MM
  if (!month || !/^\d{4}-\d{2}$/.test(month)) flash('/accounting/assets', 'error', 'اختار الشهر')
  const [y, m] = month!.split('-').map(Number)
  const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
  const { data, error } = await supabase.rpc('run_depreciation', { p_tenant: tenantId, p_to: end })
  if (error) flash('/accounting/assets', 'error', dbError(error))
  flash('/accounting/assets', 'ok', Number(data) > 0 ? 'الإهلاك اترحّل' : 'مفيش إهلاك جديد للفترة دي')
}

export async function saveMatches(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const box = str(fd, 'box')!
  const date = str(fd, 'date')!
  const back = `/accounting/reconcile?box=${encodeURIComponent(box)}&date=${encodeURIComponent(date)}&balance=${encodeURIComponent(str(fd, 'balance') ?? '')}`
  const ids = fd.getAll('line').map(Number).filter(Number.isInteger)
  const { error } = await supabase.rpc('set_bank_matches', { p_tenant: tenantId, p_box: box, p_statement: date, p_add: ids, p_remove: [] })
  if (error) flash(back, 'error', dbError(error))
  flash(back, 'ok', 'المطابقة اتحفظت')
}

export async function removeMatch(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const box = str(fd, 'box')!
  const date = str(fd, 'date')!
  const back = `/accounting/reconcile?box=${encodeURIComponent(box)}&date=${encodeURIComponent(date)}&balance=${encodeURIComponent(str(fd, 'balance') ?? '')}`
  const { error } = await supabase.rpc('set_bank_matches', { p_tenant: tenantId, p_box: box, p_statement: date, p_add: [], p_remove: [num(fd, 'line')] })
  if (error) flash(back, 'error', dbError(error))
  flash(back, 'ok', 'المطابقة اتلغت')
}
