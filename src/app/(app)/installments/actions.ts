'use server'

import { getContext } from '@/lib/context'
import { dbError, flash, num, str } from '@/lib/form'
import { todayLocal } from '@/lib/tz'

export async function rescheduleInstallments(fd: FormData) {
  const { supabase } = await getContext()
  const sale = str(fd, 'sale_id')!
  const early = str(fd, 'mode') === 'early'
  const amount = num(fd, 'delta') ?? 0
  if (amount < 0) flash(`/sales/${sale}`, 'error', 'اكتب المبلغ من غير سالب')
  const { error } = await supabase.rpc('reschedule_installments', {
    p_sale: sale,
    p_count: early ? 1 : num(fd, 'count'),
    p_first: early ? todayLocal() : str(fd, 'first'),
    p_interval: early ? 1 : num(fd, 'interval'),
    p_delta: early ? -amount : amount,
    p_reason: str(fd, 'reason'),
  })
  if (error) flash(`/sales/${sale}`, 'error', dbError(error))
  flash(`/sales/${sale}`, 'ok', early ? 'اتسجل الخصم، والمتبقي بقى قسط واحد مستحق النهارده' : 'الجدول الجديد اتحفظ')
}

export async function installmentCheque(fd: FormData) {
  const { supabase } = await getContext()
  const sale = str(fd, 'sale_id')!
  const { error } = await supabase.rpc('register_installment_cheque', {
    p_installment: str(fd, 'installment_id'),
    p_no: str(fd, 'cheque_no'),
    p_bank: str(fd, 'bank_name'),
    p_amount: num(fd, 'amount'),
    p_issue: todayLocal(),
    p_due: str(fd, 'due_date'),
  })
  if (error) flash(`/sales/${sale}`, 'error', dbError(error))
  flash(`/sales/${sale}`, 'ok', 'الشيك اتسجل على القسط، وهيتحسب مدفوع لما يتحصّل')
}
