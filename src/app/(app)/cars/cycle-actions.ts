'use server'

import { revalidatePath } from 'next/cache'
import { getContext } from '@/lib/context'
import { dbError, flash, num, str } from '@/lib/form'
import { todayLocal } from '@/lib/tz'
import { deliveryItems, inspectionItems, inspectionStates, type InspectionItems } from '@/lib/car-cycle'

const prepPath = (fd: FormData) => (str(fd, 'back') === '/prep' ? '/prep' : `/cars/${str(fd, 'car_id')}/prep`)

export async function saveInspection(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const back = prepPath(fd)
  const items: InspectionItems = {}
  for (const k of Object.keys(inspectionItems)) {
    const s = str(fd, `s_${k}`) ?? 'na'
    if (!(s in inspectionStates)) flash(back, 'error', 'حالة غير صحيحة')
    const n = str(fd, `n_${k}`)?.slice(0, 300)
    items[k] = { s: s as keyof typeof inspectionStates, ...(n && { n }) }
  }
  if (Object.values(items).every((x) => x.s === 'na')) flash(back, 'error', 'حدد حالة بند واحد على الأقل')
  const { error } = await supabase.from('car_inspections').insert({
    tenant_id: tenantId, car_id: str(fd, 'car_id'), inspected_on: str(fd, 'inspected_on') ?? todayLocal(), mileage_km: num(fd, 'mileage_km'), items, notes: str(fd, 'notes'),
  })
  if (error) flash(back, 'error', dbError(error))
  flash(back, 'ok', 'الفحص اتحفظ')
}

export async function addPrepTask(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const back = prepPath(fd)
  const title = str(fd, 'title')
  if (!title) flash(back, 'error', 'اكتب المطلوب عمله')
  const { error } = await supabase.from('car_prep_tasks').insert({
    tenant_id: tenantId, car_id: str(fd, 'car_id'), title, assignee: str(fd, 'assignee'), due_date: str(fd, 'due_date'), est_cost: num(fd, 'est_cost'),
  })
  if (error) flash(back, 'error', dbError(error))
  flash(back, 'ok', 'اتضافت مهمة التجهيز')
}

export async function setPrepStatus(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const back = prepPath(fd)
  const { data, error } = await supabase.from('car_prep_tasks').update({ status: str(fd, 'status') }).eq('tenant_id', tenantId).eq('id', str(fd, 'id')).select('id')
  if (error || !data?.length) flash(back, 'error', dbError(error, 'مش مسموح لك بالعملية دي'))
  revalidatePath(back)
  flash(back, 'ok', 'اتحفظت الحالة')
}

export async function sendTransfer(fd: FormData) {
  const { supabase } = await getContext()
  const car = str(fd, 'car_id')
  const to = str(fd, 'to_branch')
  if (!car || !to) flash('/transfers', 'error', 'اختار العربية والفرع')
  const { error } = await supabase.rpc('transfer_send', { p_car: car, p_to: to, p_notes: str(fd, 'notes') })
  if (error) flash('/transfers', 'error', dbError(error))
  flash('/transfers', 'ok', 'إذن النقل اتعمل، والعربية في الطريق')
}

export async function closeTransfer(fd: FormData) {
  const { supabase } = await getContext()
  const received = str(fd, 'how') === 'received'
  const { error } = await supabase.rpc('transfer_close', { p_id: str(fd, 'id'), p_received: received })
  if (error) flash('/transfers', 'error', dbError(error))
  flash('/transfers', 'ok', received ? 'العربية اتستلمت في الفرع الجديد' : 'النقل اتلغى')
}

export async function saveDelivery(fd: FormData) {
  const { supabase, tenantId } = await getContext()
  const sale = str(fd, 'sale_id')
  const path = `/sales/${sale}/delivery`
  const row = {
    delivered_on: str(fd, 'delivered_on') ?? todayLocal(),
    mileage_km: num(fd, 'mileage_km'),
    keys_count: num(fd, 'keys_count'),
    fuel: str(fd, 'fuel'),
    items: Object.keys(deliveryItems).filter((k) => fd.get(`i_${k}`) === 'on'),
    receiver_name: str(fd, 'receiver_name'),
    receiver_id_no: str(fd, 'receiver_id_no'),
    notes: str(fd, 'notes'),
  }
  if (!row.receiver_name) flash(path, 'error', 'اكتب اسم المستلم')
  const id = str(fd, 'id')
  const { data, error } = id
    ? await supabase.from('sale_deliveries').update(row).eq('tenant_id', tenantId).eq('id', id).select('id')
    : await supabase.from('sale_deliveries').insert({ ...row, tenant_id: tenantId, sale_id: sale }).select('id')
  if (error || !data?.length) flash(path, 'error', dbError(error, 'مش مسموح لك بالعملية دي'))
  flash(path, 'ok', 'محضر التسليم اتحفظ')
}
