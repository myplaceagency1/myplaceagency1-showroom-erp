import Link from 'next/link'
import { notFound } from 'next/navigation'
import { can, getContext } from '@/lib/context'
import { listBoxes, listParties } from '@/lib/lookups'
import { Badge, Card, Field, Flash, LinkButton, Money, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { BoxSelect, PartySelect } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { Switcher } from '@/components/switcher'
import {
  carStatusLabel,
  carStatusTone,
  conditionLabel,
  docStatusLabel,
  docStatusTone,
  expenseLabel,
  ownershipLabel,
  reservationStatusLabel,
  saleTypeLabel,
} from '@/lib/labels'
import { fmtDate, fmtMoney, today } from '@/lib/format'
import {
  addExpense,
  endReservation,
  postDraftExpense,
  postDraftPurchase,
  receiveConsignment,
  recordPurchase,
  reserveCar,
  returnConsignment,
  setMaintenance,
  updateCar,
} from '../actions'

export default async function CarPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params
  const sp = await searchParams
  const { supabase, tenantId, role } = await getContext()

  const { data: car } = await supabase
    .from('cars')
    .select('*, owner:parties!cars_tenant_id_owner_party_id_fkey(id, name), branch:branches!cars_tenant_id_branch_id_fkey(name)')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .single()
  if (!car) notFound()

  const [prof, purchases, expenses, reservations, sales, history, parties, boxes] = await Promise.all([
    supabase.from('car_profitability').select('*').eq('car_id', id).single(),
    supabase.from('car_purchases').select('*, seller:parties!car_purchases_tenant_id_seller_party_id_fkey(id, name)').eq('car_id', id).order('created_at'),
    supabase.from('car_expenses').select('*, vendor:parties!car_expenses_tenant_id_vendor_party_id_fkey(name), box:cash_boxes!car_expenses_tenant_id_paid_from_cash_box_id_fkey(name)').eq('car_id', id).order('expense_date'),
    supabase.from('reservations').select('*, party:parties!reservations_tenant_id_party_id_fkey(id, name)').eq('car_id', id).order('reserved_at', { ascending: false }),
    supabase.from('sales').select('*, customer:parties!sales_tenant_id_customer_party_id_fkey(name)').eq('car_id', id).order('created_at', { ascending: false }),
    supabase.from('car_status_history').select('*').eq('car_id', id).order('changed_at', { ascending: false }),
    listParties(supabase, tenantId),
    listBoxes(supabase, tenantId),
  ])

  const p = prof.data
  const owner = car.owner as { id: string; name: string } | null
  const isOwned = car.ownership === 'owned'
  const inStock = ['available', 'reserved', 'in_maintenance'].includes(car.status)
  const postedPurchase = (purchases.data ?? []).find((x) => x.status === 'posted')
  const draftPurchase = (purchases.data ?? []).find((x) => x.status === 'draft')
  const activeRes = (reservations.data ?? []).find((r) => r.status === 'active')
  const hid = <input type="hidden" name="car_id" value={id} />
  const operate = can.operate(role)
  const post = can.post(role)

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {car.make} {car.model} {car.trim ?? ''} {car.model_year ?? ''}
            <Badge tone={carStatusTone[car.status]}>{carStatusLabel[car.status]}</Badge>
          </span>
        }
        subtitle={
          <>
            {conditionLabel[car.condition]} · {ownershipLabel[car.ownership]}
            {owner && (
              <>
                {' '}
                من{' '}
                <Link href={`/parties/${owner.id}`} className="text-brand-700">
                  {owner.name}
                </Link>
              </>
            )}{' '}
            · شاسيه <span className="font-mono">{car.vin}</span>
          </>
        }
        actions={
          operate && (
            <>
              {inStock && <LinkButton href={`/sales/new?car=${id}`}>بيع العربية</LinkButton>}
              {(car.status === 'available' || car.status === 'in_maintenance') && (
                <form action={setMaintenance}>
                  {hid}
                  <input type="hidden" name="to" value={car.status === 'available' ? 'in_maintenance' : 'available'} />
                  <SubmitButton variant="secondary">
                    {car.status === 'available' ? 'دخلت الصيانة' : 'خرجت من الصيانة'}
                  </SubmitButton>
                </form>
              )}
              {!isOwned && post && ['available', 'in_maintenance', 'draft'].includes(car.status) && (
                <form action={returnConsignment}>
                  {hid}
                  <SubmitButton variant="danger" confirm="ترجع العربية لصاحبها؟">
                    رجوعها لصاحبها
                  </SubmitButton>
                </form>
              )}
            </>
          )
        }
      />
      <Flash sp={sp} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isOwned ? (
          <Stat label="التكلفة الحالية" value={fmtMoney(p?.cost_in_stock)} hint="الشراء والمصاريف" />
        ) : (
          <Stat label="مستحق صاحب الأمانة" value={fmtMoney(car.consignment_net_price)} hint="عند البيع" />
        )}
        <Stat label="السعر المطلوب" value={car.asking_price ? fmtMoney(car.asking_price) : '—'} hint={car.min_price ? `أقل سعر ${fmtMoney(car.min_price)}` : undefined} />
        <Stat label="الإيرادات" value={fmtMoney(p?.revenue)} />
        <Stat label="الربح" value={fmtMoney(p?.profit)} hint={car.status === 'sold' ? 'بعد البيع' : 'لسه ما اتباعتش'} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* الشراء أو استلام الأمانة */}
        {isOwned && !postedPurchase && (
          <Card title="شراء العربية">
            {draftPurchase ? (
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span>
                  شراء مسودة من {(draftPurchase.seller as { name: string }).name} بـ <Money v={draftPurchase.price} />
                </span>
                {post && (
                  <form action={postDraftPurchase}>
                    {hid}
                    <input type="hidden" name="purchase_id" value={draftPurchase.id} />
                    <SubmitButton>ترحيل الشراء</SubmitButton>
                  </form>
                )}
              </div>
            ) : operate ? (
              <form action={recordPurchase} className="grid gap-4 sm:grid-cols-3">
                {hid}
                <Field label="البائع">
                  <PartySelect name="seller_party_id" parties={parties} />
                </Field>
                <Field label="السعر">
                  <input name="price" type="number" min={0} step="0.01" required className={inputCls} />
                </Field>
                <Field label="التاريخ">
                  <input name="purchase_date" type="date" defaultValue={today()} className={inputCls} />
                </Field>
                <div className="sm:col-span-3">
                  <SubmitButton>تسجيل الشراء</SubmitButton>
                </div>
              </form>
            ) : (
              <p className="text-sm text-gray-500">لسه الشراء ما اتسجلش.</p>
            )}
          </Card>
        )}
        {isOwned && postedPurchase && (
          <Card title="الشراء">
            <p className="text-sm">
              اتشرت من{' '}
              <Link href={`/parties/${(postedPurchase.seller as { id: string }).id}`} className="text-brand-700">
                {(postedPurchase.seller as { name: string }).name}
              </Link>{' '}
              بـ <Money v={postedPurchase.price} className="font-semibold" /> يوم {fmtDate(postedPurchase.purchase_date)}
            </p>
          </Card>
        )}
        {!isOwned && car.status === 'draft' && operate && (
          <Card title="استلام الأمانة">
            <form action={receiveConsignment} className="flex items-center justify-between gap-3">
              {hid}
              <p className="text-sm text-gray-600">العربية لسه مسودة. استلمها عشان تبقى متاحة للعرض والبيع.</p>
              <SubmitButton>استلام</SubmitButton>
            </form>
          </Card>
        )}

        {/* الحجز */}
        {activeRes ? (
          <Card title="حجز نشط">
            <p className="mb-4 text-sm">
              محجوزة لـ{' '}
              <Link href={`/parties/${(activeRes.party as { id: string }).id}`} className="font-semibold text-brand-700">
                {(activeRes.party as { name: string }).name}
              </Link>{' '}
              بعربون <Money v={activeRes.amount} className="font-semibold" />
              {activeRes.expires_at && <> لحد {fmtDate(activeRes.expires_at)}</>}
            </p>
            {operate && (
              <form action={endReservation} className="flex flex-wrap items-end gap-2">
                {hid}
                <input type="hidden" name="reservation_id" value={activeRes.id} />
                <select name="how" className={`${inputCls} max-w-[16rem]`}>
                  <option value="expired">انتهى الحجز (العربون يفضل رصيد للعميل)</option>
                  <option value="refunded">إلغاء ورد العربون</option>
                  {post && <option value="forfeited">مصادرة العربون</option>}
                </select>
                <SubmitButton variant="secondary">إنهاء الحجز</SubmitButton>
              </form>
            )}
          </Card>
        ) : (
          car.status === 'available' &&
          operate && (
            <Card title="حجز بعربون">
              <form action={reserveCar} className="grid gap-4 sm:grid-cols-2">
                {hid}
                <Field label="العميل">
                  <PartySelect name="party_id" parties={parties} />
                </Field>
                <Field label="العربون">
                  <input name="amount" type="number" min={0} step="0.01" required className={inputCls} />
                </Field>
                <Field label="اتقبض في" hint="سيبها فاضية لو لسه ما اتدفعش">
                  <BoxSelect name="cash_box_id" boxes={boxes} required={false} />
                </Field>
                <Field label="الحجز لحد">
                  <input name="expires_at" type="date" className={inputCls} />
                </Field>
                <div className="sm:col-span-2">
                  <SubmitButton>حجز العربية</SubmitButton>
                </div>
              </form>
            </Card>
          )
        )}
      </div>

      {/* المصاريف */}
      <Card title="مصاريف العربية" className="mt-6">
        <Table head={['التاريخ', 'البند', 'المبلغ', 'اتدفع من', 'الحالة', '']} empty={!expenses.data?.length}>
          {(expenses.data ?? []).map((e) => (
            <tr key={e.id}>
              <Td>{fmtDate(e.expense_date)}</Td>
              <Td>
                {expenseLabel[e.category]}
                {e.charge_to_owner && <span className="mr-2 text-xs text-gray-500">على صاحب العربية</span>}
                {e.notes && <div className="text-xs text-gray-500">{e.notes}</div>}
              </Td>
              <Td>
                <Money v={e.amount} />
              </Td>
              <Td>{(e.box as { name: string } | null)?.name ?? (e.vendor as { name: string } | null)?.name}</Td>
              <Td>
                <Badge tone={docStatusTone[e.status]}>{docStatusLabel[e.status]}</Badge>
              </Td>
              <Td>
                {e.status === 'draft' && post && (
                  <form action={postDraftExpense}>
                    {hid}
                    <input type="hidden" name="expense_id" value={e.id} />
                    <button className="text-xs font-semibold text-brand-700">ترحيل</button>
                  </form>
                )}
              </Td>
            </tr>
          ))}
        </Table>
        {operate && inStock && (
          <form action={addExpense} className="mt-5 space-y-4 border-t border-gray-100 pt-5">
            {hid}
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="البند">
                <select name="category" className={inputCls}>
                  {Object.entries(expenseLabel).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="المبلغ">
                <input name="amount" type="number" min={0} step="0.01" required className={inputCls} />
              </Field>
              <Field label="التاريخ">
                <input name="expense_date" type="date" defaultValue={today()} className={inputCls} />
              </Field>
              <Field label="ملاحظة">
                <input name="notes" className={inputCls} />
              </Field>
            </div>
            <Switcher
              name="pay_from"
              defaultValue="box"
              options={[
                {
                  value: 'box',
                  label: 'اتدفع من خزنة',
                  content: (
                    <div className="max-w-xs">
                      <BoxSelect name="cash_box_id" boxes={boxes} />
                    </div>
                  ),
                },
                {
                  value: 'vendor',
                  label: 'على حساب مورد',
                  content: (
                    <div className="max-w-xs">
                      <PartySelect name="vendor_party_id" parties={parties} placeholder="اختار المورد" />
                    </div>
                  ),
                },
              ]}
            />
            {!isOwned && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="charge_to_owner" /> المصروف على صاحب العربية (يتخصم من حسابه)
              </label>
            )}
            <SubmitButton>إضافة المصروف</SubmitButton>
          </form>
        )}
      </Card>

      {!!sales.data?.length && (
        <Card title="المبيعات" className="mt-6">
          <Table head={['التاريخ', 'العميل', 'النوع', 'السعر', 'الحالة']}>
            {(sales.data ?? []).map((s) => (
              <tr key={s.id}>
                <Td>
                  <Link href={`/sales/${s.id}`} className="text-brand-700">
                    {fmtDate(s.sale_date)}
                  </Link>
                </Td>
                <Td>{(s.customer as { name: string }).name}</Td>
                <Td>{saleTypeLabel[s.sale_type]}</Td>
                <Td>
                  <Money v={s.sale_price} />
                </Td>
                <Td>
                  <Badge tone={docStatusTone[s.status]}>{docStatusLabel[s.status]}</Badge>
                </Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="تعديل البيانات">
          {operate ? (
            <form action={updateCar} className="grid gap-4 sm:grid-cols-2">
              {hid}
              <Field label="السعر المطلوب">
                <input name="asking_price" type="number" step="0.01" defaultValue={car.asking_price ?? ''} className={inputCls} />
              </Field>
              <Field label="أقل سعر">
                <input name="min_price" type="number" step="0.01" defaultValue={car.min_price ?? ''} className={inputCls} />
              </Field>
              <Field label="رقم اللوحة">
                <input name="plate_no" defaultValue={car.plate_no ?? ''} className={inputCls} />
              </Field>
              <Field label="اللون">
                <input name="color" defaultValue={car.color ?? ''} className={inputCls} />
              </Field>
              <Field label="الكيلومترات">
                <input name="mileage_km" type="number" defaultValue={car.mileage_km ?? ''} className={inputCls} />
              </Field>
              <Field label="الضمان لحد">
                <input name="warranty_until" type="date" defaultValue={car.warranty_until ?? ''} className={inputCls} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="ملاحظات">
                  <textarea name="notes" rows={2} defaultValue={car.notes ?? ''} className={inputCls} />
                </Field>
              </div>
              <div>
                <SubmitButton variant="secondary">حفظ</SubmitButton>
              </div>
            </form>
          ) : (
            <p className="text-sm text-gray-500">عرض فقط.</p>
          )}
        </Card>
        <Card title="سجل الحالة والحجوزات">
          <ul className="space-y-2 text-sm">
            {(history.data ?? []).map((h) => (
              <li key={h.id} className="flex justify-between gap-2">
                <span>
                  {h.from_status ? `${carStatusLabel[h.from_status]} ← ` : ''}
                  {carStatusLabel[h.to_status]}
                </span>
                <span className="text-gray-500">{fmtDate(h.changed_at)}</span>
              </li>
            ))}
            {(reservations.data ?? [])
              .filter((r) => r.status !== 'active')
              .map((r) => (
                <li key={r.id} className="flex justify-between gap-2 text-gray-600">
                  <span>
                    حجز {(r.party as { name: string }).name} بـ {fmtMoney(r.amount)}: {reservationStatusLabel[r.status]}
                  </span>
                  <span className="text-gray-500">{fmtDate(r.reserved_at)}</span>
                </li>
              ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
