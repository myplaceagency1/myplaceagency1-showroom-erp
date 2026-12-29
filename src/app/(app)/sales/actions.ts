'use server'

import { redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { bool, dbError, flash, num, str } from '@/lib/form'
import { resolveFinancier } from '@/lib/financiers'
import { getLang } from '@/lib/i18n'
import { today } from '@/lib/format'
import { sumRows, type Row } from '@/lib/installments'

export async function createSale(fd: FormData) {
  const { supabase, tenantId, allow, user } = await getContext()
  const carId = str(fd, 'car_id')
  const back = `/sales/new?car=${carId ?? ''}`
  const { data: car } = await supabase.from('cars').select('branch_id').eq('id', carId).single()
  if (!car) flash(back, 'error', 'اختار العربية')

  const type = (str(fd, 'sale_type') ?? 'cash') as 'cash' | 'financed' | 'deferred' | 'installment'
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

  let rows: Row[] = []
  if (type === 'installment') {
    try {
      rows = (JSON.parse(str(fd, 'inst_rows') ?? '[]') as Row[]).map((r) => ({ due: String(r.due), amount: Number(r.amount) }))
    } catch {}
    if (!rows.length || !(sumRows(rows) > 0)) flash(back, 'error', 'راجع عدد الأقساط وأول ميعاد')
  }

  // البدل بيتراجع كله قبل ما البيع يتسجل، علشان ما يترحّلش بيع ناقص البدل
  const trade = {
    make: str(fd, 'ti_make'),
    model: str(fd, 'ti_model'),
    model_year: num(fd, 'ti_year'),
    vin: str(fd, 'ti_vin')?.toUpperCase().replace(/\s+/g, '') ?? null,
    plate_no: str(fd, 'ti_plate'),
    color: str(fd, 'ti_color'),
    mileage_km: num(fd, 'ti_mileage'),
    value: num(fd, 'ti_value'),
  }
  const hasTrade = Boolean(trade.make || trade.model || trade.vin || trade.value)
  if (hasTrade) {
    if (!trade.make || !trade.model || !trade.vin || !trade.value || trade.value <= 0)
      flash(back, 'error', 'البدل محتاج الماركة والموديل ورقم الشاسيه والقيمة')
    if (trade.vin!.length < 5 || trade.vin!.length > 30) flash(back, 'error', 'رقم شاسيه البدل مش مظبوط')
    if (trade.model_year && (trade.model_year < 1950 || trade.model_year > 2100)) flash(back, 'error', 'سنة صنع البدل مش مظبوطة')
    const { data: dup } = await supabase.from('cars').select('id').eq('tenant_id', tenantId).ilike('vin', trade.vin!).not('status', 'in', '(sold,returned_to_owner)').limit(1)
    if (dup?.length) flash(back, 'error', 'عربية البدل (نفس الشاسيه) موجودة في المخزون')
  }

  // جهة من القايمة الجاهزة بتتسجل هنا، بعد ما كل بيانات البيع اتراجعت
  if (type === 'financed') {
    const fin = await resolveFinancier(supabase, tenantId, row.financier_party_id, await getLang())
    if (fin.error) flash(back, 'error', dbError(fin.error))
    if (!fin.id) flash(back, 'error', 'اختار جهة التمويل')
    row.financier_party_id = fin.id
  }

  const { data: sale, error } = await supabase.from('sales').insert(row).select('id').single()
  if (error) flash(back, 'error', dbError(error))
  const path = `/sales/${sale.id}`

  if (hasTrade) {
    const { error: e } = await supabase.from('sale_trade_ins').insert({ tenant_id: tenantId, sale_id: sale.id, ...trade })
    if (e) flash(path, 'error', `البيع اتسجل مسودة من غير البدل، امسحه وسجله تاني: ${dbError(e)}`)
  }

  if (type === 'installment') {
    const { error: e } = await supabase.rpc('save_installment_plan', {
      p_sale: sale.id,
      p: {
        method: str(fd, 'inst_method') === 'agreed' ? 'agreed' : 'flat',
        rate: num(fd, 'inst_rate') ?? 0,
        agreed_total: num(fd, 'inst_agreed'),
        interval: num(fd, 'inst_interval') ?? 1,
        down: num(fd, 'inst_down') ?? 0,
        rows,
        guarantor_name: str(fd, 'g_name'),
        guarantor_phone: str(fd, 'g_phone'),
        guarantor_national_id: str(fd, 'g_nid'),
        guarantor_address: str(fd, 'g_address'),
      },
    })
    if (e) {
      // من غير جدول المسودة مالهاش لازمة
      const { count } = await supabase.from('sales').delete({ count: 'exact' }).eq('id', sale.id).eq('status', 'draft')
      flash(count ? back : path, 'error', dbError(e))
    }
  }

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
        notes: type === 'financed' || type === 'installment' ? 'مقدم البيع' : 'تحصيل من البيع',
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
