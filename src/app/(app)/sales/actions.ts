'use server'

import { redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { bool, dbError, flash, num, str } from '@/lib/form'
import { today } from '@/lib/format'

export async function createSale(fd: FormData) {
  const { supabase, tenantId, allow, user } = await getContext()
  const carId = str(fd, 'car_id')
  const back = `/sales/new?car=${carId ?? ''}`
  const { data: car } = await supabase.from('cars').select('branch_id').eq('id', carId).single()
  if (!car) flash(back, 'error', 'اختار العربية')

  const type = (str(fd, 'sale_type') ?? 'cash') as 'cash' | 'financed' | 'deferred'
  const row = {
    tenant_id: tenantId,
    branch_id: car.branch_id,
    car_id: carId,
    customer_party_id: str(fd, 'customer_party_id'),
    sale_date: str(fd, 'sale_date') ?? today(),
    sale_type: type,
    sale_price: num(fd, 'sale_price'),
    financier_party_id: type === 'financed' ? str(fd, 'financier_party_id') : null,
    financed_amount: type === 'financed' ? num(fd, 'financed_amount') ?? 0 : 0,
    financier_commission: type === 'financed' ? num(fd, 'financier_commission') ?? 0 : 0,
    broker_party_id: str(fd, 'broker_party_id'),
    broker_commission: num(fd, 'broker_commission') ?? 0,
    salesperson_id: user.id,
    notes: str(fd, 'notes'),
  }
  if (!row.customer_party_id || !row.sale_price) flash(back, 'error', 'اختار العميل واكتب سعر البيع')
  if (type === 'financed' && (!row.financier_party_id || !row.financed_amount))
    flash(back, 'error', 'البيع بالتمويل محتاج جهة التمويل والمبلغ الممول')
  if (row.broker_commission && !row.broker_party_id) flash(back, 'error', 'اختار السمسار أو امسح العمولة')

  const { data: sale, error } = await supabase.from('sales').insert(row).select('id').single()
  if (error) flash(back, 'error', dbError(error))
  const path = `/sales/${sale.id}`

  const messages: string[] = []
  if (bool(fd, 'post_now') && allow('sales', 'post')) {
    const { error: e } = await supabase.rpc('post_sale', { p_id: sale.id })
    if (e) flash(path, 'error', `البيع اتسجل مسودة وما اترحّلش: ${dbError(e)}`)
    messages.push('اترحّل البيع')
    // العميل المحتمل المرتبط بالعميل ده يتقفل على إنه اشترى
    await supabase
      .from('leads')
      .update({ stage: 'won', next_follow_up: null })
      .eq('tenant_id', tenantId)
      .eq('party_id', row.customer_party_id)
      .not('stage', 'in', '(won,lost)')
  } else {
    messages.push('البيع اتسجل مسودة')
  }

  const down = num(fd, 'down_payment')
  const box = str(fd, 'cash_box_id')
  if (down && box) {
    const { data: pay, error: e2 } = await supabase
      .from('payments')
      .insert({
        tenant_id: tenantId,
        direction: 'in',
        party_id: row.customer_party_id,
        cash_box_id: box,
        amount: down,
        method: str(fd, 'method') ?? 'cash',
        against: 'receivables',
        car_id: carId,
        sale_id: sale.id,
        notes: type === 'financed' ? 'مقدم البيع' : 'تحصيل من البيع',
      })
      .select('id')
      .single()
    if (e2) flash(path, 'error', `${messages[0]}، لكن التحصيل ما اتسجلش: ${dbError(e2)}`)
    if (allow('payments', 'post')) {
      const { error: e3 } = await supabase.rpc('post_payment', { p_id: pay.id })
      messages.push(e3 ? `التحصيل مسودة: ${dbError(e3)}` : 'واترحّل التحصيل')
    } else messages.push('والتحصيل مستني تأكيد الاستلام')
  }
  redirect(`${path}?ok=${encodeURIComponent(messages.join('، '))}`)
}

export async function postSale(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'sale_id')!
  const { error } = await supabase.rpc('post_sale', { p_id: id })
  if (error) flash(`/sales/${id}`, 'error', dbError(error))
  flash(`/sales/${id}`, 'ok', 'اترحّل البيع والعربية بقت مباعة')
}

export async function cancelSale(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'sale_id')!
  const reason = str(fd, 'reason')
  if (!reason) flash(`/sales/${id}`, 'error', 'اكتب سبب الإلغاء')
  const { error } = await supabase.rpc('cancel_sale', { p_id: id, p_reason: reason })
  if (error) flash(`/sales/${id}`, 'error', dbError(error))
  flash(`/sales/${id}`, 'ok', 'البيع اتلغى بقيد عكسي والعربية رجعت متاحة')
}

export async function deleteDraftSale(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'sale_id')!
  const { error } = await supabase.from('sales').delete().eq('id', id).eq('status', 'draft')
  if (error) flash(`/sales/${id}`, 'error', dbError(error))
  redirect('/sales?ok=' + encodeURIComponent('المسودة اتمسحت'))
}
