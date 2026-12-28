'use server'

import { revalidatePath } from 'next/cache'
import { getContext } from '@/lib/context'
import { bool, dbError, flash, num, str } from '@/lib/form'
import { today } from '@/lib/format'

const carPath = (id: string) => `/cars/${id}`

/** بترجّع مسار الصفحة الجاية (مش redirect) علشان الفورم يرفع الصور بعد التسجيل */
export async function createCar(fd: FormData): Promise<{ path: string; id?: string }> {
  const fail = (m: string) => ({ path: `/cars/new?error=${encodeURIComponent(m)}` })
  const { supabase, tenantId, allow } = await getContext()
  const ownership = str(fd, 'ownership') === 'consignment' ? 'consignment' : 'owned'
  const row = {
    tenant_id: tenantId,
    branch_id: str(fd, 'branch_id'),
    make: str(fd, 'make'),
    model: str(fd, 'model'),
    trim: str(fd, 'trim'),
    model_year: num(fd, 'model_year'),
    condition: str(fd, 'condition') === 'new' ? 'new' : 'used',
    vin: str(fd, 'vin')?.toUpperCase(),
    engine_no: str(fd, 'engine_no'),
    plate_no: str(fd, 'plate_no'),
    color: str(fd, 'color'),
    mileage_km: num(fd, 'mileage_km'),
    ownership,
    owner_party_id: ownership === 'consignment' ? str(fd, 'owner_party_id') : null,
    consignment_net_price: ownership === 'consignment' ? num(fd, 'consignment_net_price') : null,
    asking_price: num(fd, 'asking_price'),
    min_price: num(fd, 'min_price'),
    warranty_until: str(fd, 'warranty_until'),
    notes: str(fd, 'notes'),
  }
  if (!row.make || !row.model || !row.vin) return fail('الماركة والموديل ورقم الشاسيه مطلوبين')
  if (ownership === 'consignment' && (!row.owner_party_id || !row.consignment_net_price))
    return fail('عربية الأمانة محتاجة صاحبها والمبلغ المتفق عليه')

  const { data: car, error } = await supabase.from('cars').insert(row).select('id').single()
  if (error) return fail(dbError(error))

  // الشراء أو استلام الأمانة في نفس الخطوة
  let msg = 'اتسجلت العربية'
  if (ownership === 'owned') {
    const seller = str(fd, 'seller_party_id')
    const price = num(fd, 'purchase_price')
    if (seller && price) {
      const r = await insertAndPostPurchase(car.id, seller, price, str(fd, 'purchase_date') ?? today())
      msg = r ?? 'اتسجلت العربية واترحّل الشراء'
    }
  } else if (allow('cars', 'edit')) {
    const { error: e2 } = await supabase.rpc('receive_consignment', { p_car: car.id })
    msg = e2 ? `اتسجلت العربية، لكن الاستلام ما اتمش: ${dbError(e2)}` : 'اتسجلت عربية الأمانة وبقت متاحة'
  }
  return { id: car.id, path: `${carPath(car.id)}?ok=${encodeURIComponent(msg)}` }
}

async function insertAndPostPurchase(carId: string, seller: string, price: number, date: string): Promise<string | null> {
  const { supabase, tenantId, allow } = await getContext()
  const { data: p, error } = await supabase
    .from('car_purchases')
    .insert({ tenant_id: tenantId, car_id: carId, seller_party_id: seller, price, purchase_date: date })
    .select('id')
    .single()
  if (error) return `الشراء ما اتسجلش: ${dbError(error)}`
  if (!allow('purchases', 'post')) return 'الشراء اتسجل مسودة، والمحاسب هيرحّله'
  const { error: e2 } = await supabase.rpc('post_purchase', { p_id: p.id })
  if (e2) return `الشراء اتسجل مسودة وما اترحّلش: ${dbError(e2)}`
  return null
}

export async function recordPurchase(fd: FormData) {
  const id = str(fd, 'car_id')!
  const seller = str(fd, 'seller_party_id')
  const price = num(fd, 'price')
  if (!seller || !price) flash(carPath(id), 'error', 'اختار البائع واكتب السعر')
  const r = await insertAndPostPurchase(id, seller, price, str(fd, 'purchase_date') ?? today())
  revalidatePath(carPath(id))
  flash(carPath(id), r ? 'error' : 'ok', r ?? 'اترحّل الشراء والعربية بقت متاحة')
}

export async function postDraftPurchase(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'car_id')!
  const { error } = await supabase.rpc('post_purchase', { p_id: str(fd, 'purchase_id') })
  if (error) flash(carPath(id), 'error', dbError(error))
  flash(carPath(id), 'ok', 'اترحّل الشراء')
}

export async function receiveConsignment(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'car_id')!
  const { error } = await supabase.rpc('receive_consignment', { p_car: id })
  if (error) flash(carPath(id), 'error', dbError(error))
  flash(carPath(id), 'ok', 'اتستلمت الأمانة والعربية بقت متاحة')
}

export async function updateCar(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'car_id')!
  const { error } = await supabase
    .from('cars')
    .update({
      asking_price: num(fd, 'asking_price'),
      min_price: num(fd, 'min_price'),
      plate_no: str(fd, 'plate_no'),
      color: str(fd, 'color'),
      mileage_km: num(fd, 'mileage_km'),
      warranty_until: str(fd, 'warranty_until'),
      notes: str(fd, 'notes'),
    })
    .eq('id', id)
  if (error) flash(carPath(id), 'error', dbError(error))
  flash(carPath(id), 'ok', 'اتحفظت البيانات')
}

export async function setMaintenance(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'car_id')!
  const to = str(fd, 'to') === 'in_maintenance' ? 'in_maintenance' : 'available'
  const { error } = await supabase.from('cars').update({ status: to }).eq('id', id)
  if (error) flash(carPath(id), 'error', dbError(error))
  flash(carPath(id), 'ok', to === 'in_maintenance' ? 'العربية دخلت الصيانة' : 'العربية رجعت متاحة')
}

export async function addExpense(fd: FormData) {
  const { supabase, tenantId, allow } = await getContext()
  const id = str(fd, 'car_id')!
  const payFrom = str(fd, 'pay_from')
  const row = {
    tenant_id: tenantId,
    car_id: id,
    category: str(fd, 'category') ?? 'other',
    amount: num(fd, 'amount'),
    expense_date: str(fd, 'expense_date') ?? today(),
    paid_from_cash_box_id: payFrom === 'box' ? str(fd, 'cash_box_id') : null,
    vendor_party_id: payFrom === 'vendor' ? str(fd, 'vendor_party_id') : null,
    charge_to_owner: bool(fd, 'charge_to_owner'),
    notes: str(fd, 'notes'),
  }
  if (!row.amount) flash(carPath(id), 'error', 'اكتب مبلغ المصروف')
  if (!row.paid_from_cash_box_id && !row.vendor_party_id) flash(carPath(id), 'error', 'اختار الخزنة أو المورد')
  const { data, error } = await supabase.from('car_expenses').insert(row).select('id').single()
  if (error) flash(carPath(id), 'error', dbError(error))
  if (!allow('expenses', 'post')) flash(carPath(id), 'ok', 'المصروف اتسجل مسودة، والمحاسب هيرحّله')
  const { error: e2 } = await supabase.rpc('post_car_expense', { p_id: data.id })
  if (e2) flash(carPath(id), 'error', `المصروف اتسجل مسودة وما اترحّلش: ${dbError(e2)}`)
  flash(carPath(id), 'ok', 'اترحّل المصروف')
}

export async function postDraftExpense(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'car_id')!
  const { error } = await supabase.rpc('post_car_expense', { p_id: str(fd, 'expense_id') })
  if (error) flash(carPath(id), 'error', dbError(error))
  flash(carPath(id), 'ok', 'اترحّل المصروف')
}

export async function reserveCar(fd: FormData) {
  const { supabase, tenantId, allow } = await getContext()
  const id = str(fd, 'car_id')!
  const party = str(fd, 'party_id')
  const amount = num(fd, 'amount')
  if (!party || !amount) flash(carPath(id), 'error', 'اختار العميل واكتب العربون')
  const { data: res, error } = await supabase
    .from('reservations')
    .insert({
      tenant_id: tenantId,
      car_id: id,
      party_id: party,
      amount,
      expires_at: str(fd, 'expires_at'),
      notes: str(fd, 'notes'),
    })
    .select('id')
    .single()
  if (error) flash(carPath(id), 'error', dbError(error))

  const box = str(fd, 'cash_box_id')
  if (box) {
    const { data: pay, error: e2 } = await supabase
      .from('payments')
      .insert({
        tenant_id: tenantId,
        direction: 'in',
        party_id: party,
        cash_box_id: box,
        amount,
        against: 'receivables',
        car_id: id,
        reservation_id: res.id,
        notes: 'عربون حجز',
      })
      .select('id')
      .single()
    if (e2) flash(carPath(id), 'error', `الحجز اتعمل لكن العربون ما اتسجلش: ${dbError(e2)}`)
    if (allow('payments', 'post')) {
      const { error: e3 } = await supabase.rpc('post_payment', { p_id: pay.id })
      if (e3) flash(carPath(id), 'error', `الحجز اتعمل والعربون اتسجل مسودة: ${dbError(e3)}`)
    } else {
      flash(carPath(id), 'ok', 'الحجز اتعمل، والعربون مستني تأكيد الاستلام من المحاسب')
    }
  }
  flash(carPath(id), 'ok', 'العربية اتحجزت')
}

export async function endReservation(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'car_id')!
  const resId = str(fd, 'reservation_id')!
  const how = str(fd, 'how')
  if (how === 'forfeited') {
    const { error } = await supabase.rpc('forfeit_reservation', { p_id: resId })
    if (error) flash(carPath(id), 'error', dbError(error))
    flash(carPath(id), 'ok', 'العربون اتصادر والعربية رجعت متاحة')
  }
  const status = how === 'refunded' ? 'refunded' : 'expired'
  const { error } = await supabase.from('reservations').update({ status }).eq('id', resId)
  if (error) flash(carPath(id), 'error', dbError(error))
  flash(
    carPath(id),
    'ok',
    status === 'refunded' ? 'الحجز اتلغى. سجل صرف العربون للعميل من شاشة المدفوعات' : 'الحجز انتهى والعربية رجعت متاحة',
  )
}

export async function returnConsignment(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'car_id')!
  const { error } = await supabase.rpc('return_consignment', { p_car: id })
  if (error) flash(carPath(id), 'error', dbError(error))
  flash(carPath(id), 'ok', 'العربية رجعت لصاحبها')
}

export async function savePaperwork(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const id = str(fd, 'car_id')!
  const { error } = await supabase.from('car_paperwork').upsert(
    {
      tenant_id: tenantId,
      car_id: id,
      item: str(fd, 'item'),
      status: str(fd, 'status') ?? 'pending',
      due_date: str(fd, 'due_date'),
      notes: str(fd, 'notes'),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'car_id,item' },
  )
  if (error) flash(carPath(id), 'error', dbError(error))
  flash(carPath(id), 'ok', 'اتحفظت متابعة الورق')
}
