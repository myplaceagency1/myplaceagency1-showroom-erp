'use server'

import { redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { dbError, flash, num, str } from '@/lib/form'
import { importStatusLabel } from '@/lib/labels'

function fields(fd: FormData) {
  return {
    customer_party_id: str(fd, 'customer_party_id'),
    supplier_party_id: str(fd, 'supplier_party_id'),
    make: str(fd, 'make'),
    model: str(fd, 'model'),
    trim: str(fd, 'trim'),
    model_year: num(fd, 'model_year'),
    color: str(fd, 'color'),
    specs: str(fd, 'specs'),
    origin_country: str(fd, 'origin_country'),
    sale_price: num(fd, 'sale_price'),
    deposit_agreed: num(fd, 'deposit_agreed'),
    currency: str(fd, 'currency') ?? 'USD',
    purchase_price_fc: num(fd, 'purchase_price_fc'),
    fx_rate: num(fd, 'fx_rate'),
    shipping_cost: num(fd, 'shipping_cost'),
    customs_cost: num(fd, 'customs_cost'),
    clearance_cost: num(fd, 'clearance_cost'),
    other_costs: num(fd, 'other_costs'),
    expected_arrival: str(fd, 'expected_arrival'),
    shipment_ref: str(fd, 'shipment_ref'),
    notes: str(fd, 'notes'),
  }
}

export async function createImportOrder(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const f = fields(fd)
  if (!f.make || !f.model) flash('/imports/new', 'error', 'اكتب الماركة والموديل')
  const { data, error } = await supabase
    .from('import_orders')
    .insert({ tenant_id: tenantId, ...f, lead_id: str(fd, 'lead_id') })
    .select('id')
    .single()
  if (error) flash('/imports/new', 'error', dbError(error))
  redirect(`/imports/${data.id}?ok=${encodeURIComponent('طلب الاستيراد اتسجل')}`)
}

export async function updateImportOrder(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'id')!
  const f = fields(fd)
  if (!f.make || !f.model) flash(`/imports/${id}`, 'error', 'اكتب الماركة والموديل')
  const { error } = await supabase.from('import_orders').update(f).eq('id', id)
  if (error) flash(`/imports/${id}`, 'error', dbError(error))
  flash(`/imports/${id}`, 'ok', 'اتحفظت التعديلات')
}

export async function setImportStatus(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const id = str(fd, 'id')!
  const status = str(fd, 'status')!
  if (!(status in importStatusLabel)) flash(`/imports/${id}`, 'error', 'حالة مش معروفة')
  const { error } = await supabase.from('import_orders').update({ status }).eq('id', id)
  if (error) flash(`/imports/${id}`, 'error', dbError(error))
  const note = str(fd, 'note')
  if (note) await supabase.from('import_order_events').insert({ tenant_id: tenantId, order_id: id, status, notes: note })
  flash(`/imports/${id}`, 'ok', 'الحالة اتحدثت')
}

export async function linkImportCar(fd: FormData) {
  const { supabase } = await getContext()
  const id = str(fd, 'id')!
  const { error } = await supabase.from('import_orders').update({ car_id: str(fd, 'car_id'), status: 'arrived' }).eq('id', id)
  if (error) flash(`/imports/${id}`, 'error', dbError(error))
  flash(`/imports/${id}`, 'ok', 'العربية اتربطت بالطلب')
}
