'use server'

import { redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { bool, dbError, flash, num, str } from '@/lib/form'
import { today } from '@/lib/format'

export async function createPayment(fd: FormData) {
  const { supabase, tenantId, allow } = await getContext()
  const direction = str(fd, 'direction') === 'out' ? 'out' : 'in'
  const back = `/payments/new?direction=${direction}`
  const against = str(fd, 'against') ?? (direction === 'in' ? 'receivables' : 'payables')
  const row = {
    tenant_id: tenantId,
    direction,
    party_id: against === 'expense' ? null : str(fd, 'party_id'),
    expense_account_id: against === 'expense' ? str(fd, 'expense_account_id') : null,
    cash_box_id: str(fd, 'cash_box_id'),
    amount: num(fd, 'amount'),
    method: str(fd, 'method') ?? 'cash',
    payment_date: str(fd, 'payment_date') ?? today(),
    reference: str(fd, 'reference'),
    against: against === 'expense' && direction === 'out' ? 'expense' : against === 'payables' ? 'payables' : 'receivables',
    sale_id: str(fd, 'sale_id'),
    notes: str(fd, 'notes'),
  }
  if ((!row.party_id && !row.expense_account_id) || !row.cash_box_id || !row.amount) flash(back, 'error', 'اختار الطرف أو البند والخزنة واكتب المبلغ')
  // تحصيل من عميل عليه أقساط من غير ما البيع يتحدد: نربطه بالبيع علشان القسط يتقفل
  if (direction === 'in' && row.against === 'receivables' && row.party_id && !row.sale_id) {
    const { data: open } = await supabase
      .rpc('installment_rows', { p_tenant: tenantId })
      .eq('customer_id', row.party_id)
      .gt('remaining', 0)
    const sales = [...new Set(((open ?? []) as { sale_id: string }[]).map((r) => r.sale_id))]
    if (sales.length > 1) flash(`/parties/${row.party_id}`, 'error', 'العميل عليه أقساط أكتر من عربية، حصّل من صفحة أقساط العملاء')
    row.sale_id = sales[0] ?? null
  }
  const { data, error } = await supabase.from('payments').insert(row).select('id').single()
  if (error) flash(back, 'error', dbError(error))
  let msg = direction === 'in' ? 'اتسجل التحصيل، ومستني تأكيد الاستلام' : 'اتبعت طلب الصرف، ومستني الاعتماد'
  if (bool(fd, 'post_now') && allow('payments', 'post')) {
    const { error: e } = await supabase.rpc('post_payment', { p_id: data.id })
    if (e) flash('/payments', 'error', `اتسجلت مسودة وما اترحّلتش: ${dbError(e)}`)
    msg = direction === 'in' ? 'اترحّل القبض' : 'اترحّل الصرف'
  }
  const ret = str(fd, 'return_to')
  redirect(`${ret ?? '/payments'}?ok=${encodeURIComponent(msg)}`)
}

export async function postPayment(fd: FormData) {
  const { supabase } = await getContext()
  const { error } = await supabase.rpc('post_payment', { p_id: str(fd, 'payment_id') })
  if (error) flash('/payments', 'error', dbError(error))
  flash('/payments', 'ok', 'اترحّلت الحركة')
}

export async function reversePayment(fd: FormData) {
  const { supabase } = await getContext()
  const entry = str(fd, 'entry_id')
  const { error } = await supabase.rpc('reverse_entry', { p_entry: entry, p_reason: 'إلغاء حركة خزنة' })
  if (error) flash('/payments', 'error', dbError(error))
  flash('/payments', 'ok', 'اتعمل قيد عكسي للحركة')
}

export async function deleteDraftPayment(fd: FormData) {
  const { supabase } = await getContext()
  const { error } = await supabase.from('payments').delete().eq('id', str(fd, 'payment_id')).eq('status', 'draft')
  if (error) flash('/payments', 'error', dbError(error))
  flash('/payments', 'ok', 'المسودة اتمسحت')
}
