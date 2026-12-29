import { getT, tm, tf } from '@/lib/i18n'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getContext } from '@/lib/context'
import { listBoxes, listParties } from '@/lib/lookups'
import { Badge, Card, Field, Flash, LinkButton, Money, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { BoxSelect, PartySelect } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { Switcher } from '@/components/switcher'
import { CarFiles } from '@/components/car-files'
import { paperworkItems, paperworkStatus } from '@/lib/paperwork'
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
import { daysSince, stockSince } from '@/lib/car-cycle'
import { todayLocal } from '@/lib/tz'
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
  savePaperwork,
  setMaintenance,
  updateCar,
} from '../actions'

export default async function CarPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const t = await getT()
  const { id } = await params
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()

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

  const [{ data: fileRows }, { data: papers }] = await Promise.all([
    supabase.from('car_files').select('id, kind, file_name, storage_path, is_cover').eq('car_id', id).eq('tenant_id', tenantId).order('is_cover', { ascending: false }).order('created_at'),
    supabase.from('car_paperwork').select('item, status, due_date, notes').eq('car_id', id).eq('tenant_id', tenantId),
  ])
  const signed = fileRows?.length
    ? (await supabase.storage.from('car-files').createSignedUrls(fileRows.map((f) => f.storage_path), 3600)).data
    : []
  const files = (fileRows ?? []).map((f) => ({ ...f, url: signed?.find((s) => s.path === f.storage_path)?.signedUrl ?? null }))

  const p = prof.data
  const owner = car.owner as { id: string; name: string } | null
  const isOwned = car.ownership === 'owned'
  const inStock = ['available', 'reserved', 'in_maintenance'].includes(car.status)
  const postedPurchase = (purchases.data ?? []).find((x) => x.status === 'posted')
  const draftPurchase = (purchases.data ?? []).find((x) => x.status === 'draft')
  const activeRes = (reservations.data ?? []).find((r) => r.status === 'active')
  const hid = <input type="hidden" name="car_id" value={id} />
  const canEditCar = allow('cars', 'edit')
  const canSell = allow('sales', 'create')
  const canReserve = allow('reservations', 'create')
  const canEndReservation = allow('reservations', 'edit')
  const canForfeit = allow('reservations', 'post')
  const canBuy = allow('purchases', 'create')
  const canPostBuy = allow('purchases', 'post')
  const canAddExp = allow('expenses', 'create')
  const canPostExp = allow('expenses', 'post')
  const canSeeCosts = allow('purchases', 'view')

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {car.make} {car.model} {car.trim ?? ''} {car.model_year ?? ''}
            <Badge tone={carStatusTone[car.status]}>{t(carStatusLabel[car.status])}</Badge>
          </span>
        }
        subtitle={
          <>
            {t(conditionLabel[car.condition])} · {t(ownershipLabel[car.ownership])}
            {owner && (
              <>
                {' '}
                {t('من')}{' '}
                <Link href={`/parties/${owner.id}`} className="text-brand-700">
                  {owner.name}
                </Link>
              </>
            )}{' '}
            {t('· شاسيه')} <span className="font-mono">{car.vin}</span>
          </>
        }
        actions={
          (canSell || canEditCar || allow('calendar', 'create')) && (
            <>
              {inStock && allow('calendar', 'create') && (
                <LinkButton href={`/calendar/new?car=${id}`} variant="secondary">
                  {t('حدد ميعاد معاينة')}
                </LinkButton>
              )}
              {inStock && canSell && <LinkButton href={`/sales/new?car=${id}`}>{t('بيع العربية')}</LinkButton>}
              {inStock && car.asking_price && (
                <LinkButton href={`/calculator?price=${car.asking_price}`} variant="secondary">
                  {t('حاسبة التقسيط')}
                </LinkButton>
              )}
              {canEditCar && (car.status === 'available' || car.status === 'in_maintenance') && (
                <form action={setMaintenance}>
                  {hid}
                  <input type="hidden" name="to" value={car.status === 'available' ? 'in_maintenance' : 'available'} />
                  <SubmitButton variant="secondary">
                    {car.status === 'available' ? t('دخلت الصيانة') : t('خرجت من الصيانة')}
                  </SubmitButton>
                </form>
              )}
              {!isOwned && canEditCar && ['available', 'in_maintenance', 'draft'].includes(car.status) && (
                <form action={returnConsignment}>
                  {hid}
                  <SubmitButton variant="danger" confirm={t('ترجع العربية لصاحبها؟')}>
                    {t('رجوعها لصاحبها')}
                  </SubmitButton>
                </form>
              )}
            </>
          )
        }
      />
      <Flash sp={sp} />
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span>{t('الفرع')}: <b>{(car.branch as { name: string } | null)?.name ?? '—'}</b></span>
        {inStock && <span>{tf(t, 'في المخزون من {0} يوم', daysSince(stockSince(car), todayLocal()))}</span>}
        <Link href={`/cars/${id}/prep`} className="inline-flex min-h-10 items-center font-semibold text-brand-700">{t('الفحص والتجهيز')}</Link>
        {inStock && canEditCar && <Link href={`/transfers?car=${id}`} className="inline-flex min-h-10 items-center font-semibold text-brand-700">{t('نقل لفرع تاني')}</Link>}
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isOwned ? (
          <Stat label={t('التكلفة الحالية')} value={fmtMoney(p?.cost_in_stock)} hint={t('الشراء والمصاريف')} />
        ) : (
          <Stat label={t('مستحق صاحب الأمانة')} value={fmtMoney(car.consignment_net_price)} hint={t('عند البيع')} />
        )}
        <Stat label={t('السعر المطلوب')} value={car.asking_price ? fmtMoney(car.asking_price) : '—'} hint={car.min_price ? tf(t, 'أقل سعر {0}', fmtMoney(car.min_price)) : undefined} />
        <Stat label={t('الإيرادات')} value={fmtMoney(p?.revenue)} />
        <Stat label={t('الربح')} value={fmtMoney(p?.profit)} hint={car.status === 'sold' ? t('بعد البيع') : t('لسه ما اتباعتش')} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* الشراء أو استلام الأمانة */}
        {isOwned && !postedPurchase && (
          <Card title={t('شراء العربية')}>
            {draftPurchase ? (
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span>
                  {t('شراء مسودة من')} {(draftPurchase.seller as { name: string }).name} {t('بـ')} <Money v={draftPurchase.price} />
                </span>
                {canPostBuy && (
                  <form action={postDraftPurchase}>
                    {hid}
                    <input type="hidden" name="purchase_id" value={draftPurchase.id} />
                    <SubmitButton>{t('ترحيل الشراء')}</SubmitButton>
                  </form>
                )}
              </div>
            ) : canBuy ? (
              <form action={recordPurchase} className="grid gap-4 sm:grid-cols-3">
                {hid}
                <Field label={t('البائع')}>
                  <PartySelect name="seller_party_id" parties={parties} />
                </Field>
                <Field label={t('السعر')}>
                  <input name="price" type="number" min={0} step="0.01" required className={inputCls} />
                </Field>
                <Field label={t('التاريخ')}>
                  <input name="purchase_date" type="date" defaultValue={today()} className={inputCls} />
                </Field>
                <div className="sm:col-span-3">
                  <SubmitButton>{t('تسجيل الشراء')}</SubmitButton>
                </div>
              </form>
            ) : (
              <p className="text-sm text-gray-500">{t('لسه الشراء ما اتسجلش.')}</p>
            )}
          </Card>
        )}
        {isOwned && postedPurchase && (
          <Card title={t('الشراء')}>
            <p className="text-sm">
              {t('اتشرت من')}{' '}
              <Link href={`/parties/${(postedPurchase.seller as { id: string }).id}`} className="text-brand-700">
                {(postedPurchase.seller as { name: string }).name}
              </Link>{' '}
              {t('بـ')} <Money v={postedPurchase.price} className="font-semibold" /> {t('يوم')} {fmtDate(postedPurchase.purchase_date)}
            </p>
          </Card>
        )}
        {!isOwned && car.status === 'draft' && canEditCar && (
          <Card title={t('استلام الأمانة')}>
            <form action={receiveConsignment} className="flex items-center justify-between gap-3">
              {hid}
              <p className="text-sm text-gray-600">{t('العربية لسه مسودة. استلمها عشان تبقى متاحة للعرض والبيع.')}</p>
              <SubmitButton>{t('استلام')}</SubmitButton>
            </form>
          </Card>
        )}

        {/* الحجز */}
        {activeRes ? (
          <Card title={t('حجز نشط')}>
            <p className="mb-4 text-sm">
              {t('محجوزة لـ')}{' '}
              <Link href={`/parties/${(activeRes.party as { id: string }).id}`} className="font-semibold text-brand-700">
                {(activeRes.party as { name: string }).name}
              </Link>{' '}
              {t('بعربون')} <Money v={activeRes.amount} className="font-semibold" />
              {activeRes.expires_at && <> {t('لحد')} {fmtDate(activeRes.expires_at)}</>}
            </p>
            <p className="mb-4">
              <Link href={`/cars/${id}/receipt/${activeRes.id}`} className="text-sm font-semibold text-brand-700">
                {t('طباعة إيصال العربون')}
              </Link>
            </p>
            {canEndReservation && (
              <form action={endReservation} className="flex flex-wrap items-end gap-2">
                {hid}
                <input type="hidden" name="reservation_id" value={activeRes.id} />
                <select name="how" className={`${inputCls} max-w-[16rem]`}>
                  <option value="expired">{t('انتهى الحجز (العربون يفضل رصيد للعميل)')}</option>
                  <option value="refunded">{t('إلغاء ورد العربون')}</option>
                  {canForfeit && <option value="forfeited">{t('مصادرة العربون')}</option>}
                </select>
                <SubmitButton variant="secondary">{t('إنهاء الحجز')}</SubmitButton>
              </form>
            )}
          </Card>
        ) : (
          car.status === 'available' &&
          canReserve && (
            <Card title={t('حجز بعربون')}>
              <form action={reserveCar} className="grid gap-4 sm:grid-cols-2">
                {hid}
                <Field label={t('العميل')}>
                  <PartySelect name="party_id" parties={parties} />
                </Field>
                <Field label={t('العربون')}>
                  <input name="amount" type="number" min={0} step="0.01" required className={inputCls} />
                </Field>
                <Field label={t('اتقبض في')} hint={t('سيبها فاضية لو لسه ما اتدفعش')}>
                  <BoxSelect name="cash_box_id" boxes={boxes} required={false} />
                </Field>
                <Field label={t('الحجز لحد')}>
                  <input name="expires_at" type="date" className={inputCls} />
                </Field>
                <div className="sm:col-span-2">
                  <SubmitButton>{t('حجز العربية')}</SubmitButton>
                </div>
              </form>
            </Card>
          )
        )}
      </div>

      <Card
        title={t('الصور والأوراق')}
        className="mt-6"
        actions={<Link href={`/cars/${id}/quote`} className="text-sm font-semibold text-brand-700">{t('عرض سعر للعميل')}</Link>}
      >
        <CarFiles tenantId={tenantId} carId={id} files={files} canEdit={canEditCar} canDelete={allow('cars', 'delete')} />
      </Card>

      <Card title={t('متابعة الورق')} className="mt-6">
        <ul className="divide-y divide-gray-100">
          {Object.entries(paperworkItems).map(([key, label]) => {
            const row = (papers ?? []).find((x) => x.item === key)
            const late = row?.due_date && row.due_date < today() && !['done', 'not_needed'].includes(row.status)
            return (
              <li key={key} className="py-3">
                <form action={savePaperwork} className="grid items-center gap-2 sm:grid-cols-[10rem_10rem_10rem_1fr_auto]">
                  {hid}
                  <input type="hidden" name="item" value={key} />
                  <span className="text-sm font-medium">
                    {t(label)} {late && <Badge tone="red">{t('متأخر')}</Badge>}
                  </span>
                  <select name="status" defaultValue={row?.status ?? 'pending'} disabled={!canEditCar} aria-label={t('الحالة')} className={inputCls}>
                    {Object.entries(paperworkStatus).map(([k, l]) => (
                      <option key={k} value={k}>{t(l)}</option>
                    ))}
                  </select>
                  <input name="due_date" type="date" defaultValue={row?.due_date ?? ''} disabled={!canEditCar} aria-label={t('الميعاد')} className={inputCls} />
                  <input name="notes" defaultValue={row?.notes ?? ''} disabled={!canEditCar} placeholder={t('ملاحظة')} className={inputCls} />
                  {canEditCar && <SubmitButton variant="secondary">{t('حفظ')}</SubmitButton>}
                </form>
              </li>
            )
          })}
        </ul>
      </Card>

      {/* المصاريف */}
      <Card title={t('مصاريف العربية')} className="mt-6">
        <Table head={[t('التاريخ'), t('البند'), t('المبلغ'), t('اتدفع من'), t('الحالة'), '']} empty={!expenses.data?.length}>
          {(expenses.data ?? []).map((e) => (
            <tr key={e.id}>
              <Td>{fmtDate(e.expense_date)}</Td>
              <Td>
                {t(expenseLabel[e.category])}
                {e.charge_to_owner && <span className="ms-2 text-xs text-gray-500">{t('على صاحب العربية')}</span>}
                {e.notes && <div className="text-xs text-gray-500">{e.notes}</div>}
              </Td>
              <Td>
                <Money v={e.amount} />
              </Td>
              <Td>{(e.box as { name: string } | null)?.name ?? (e.vendor as { name: string } | null)?.name}</Td>
              <Td>
                <Badge tone={docStatusTone[e.status]}>{t(docStatusLabel[e.status])}</Badge>
              </Td>
              <Td>
                {e.status === 'draft' && canPostExp && (
                  <form action={postDraftExpense}>
                    {hid}
                    <input type="hidden" name="expense_id" value={e.id} />
                    <button className="text-xs font-semibold text-brand-700">{t('ترحيل')}</button>
                  </form>
                )}
              </Td>
            </tr>
          ))}
        </Table>
        {canAddExp && inStock && (
          <form action={addExpense} className="mt-5 space-y-4 border-t border-gray-100 pt-5">
            {hid}
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label={t('البند')}>
                <select name="category" className={inputCls}>
                  {Object.entries(tm(t, expenseLabel)).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('المبلغ')}>
                <input name="amount" type="number" min={0} step="0.01" required className={inputCls} />
              </Field>
              <Field label={t('التاريخ')}>
                <input name="expense_date" type="date" defaultValue={today()} className={inputCls} />
              </Field>
              <Field label={t('ملاحظة')}>
                <input name="notes" className={inputCls} />
              </Field>
            </div>
            <Switcher
              name="pay_from"
              defaultValue="box"
              options={[
                {
                  value: 'box',
                  label: t('اتدفع من خزنة'),
                  content: (
                    <div className="max-w-xs">
                      <BoxSelect name="cash_box_id" boxes={boxes} />
                    </div>
                  ),
                },
                {
                  value: 'vendor',
                  label: t('على حساب مورد'),
                  content: (
                    <div className="max-w-xs">
                      <PartySelect name="vendor_party_id" parties={parties} placeholder={t('اختار المورد')} />
                    </div>
                  ),
                },
              ]}
            />
            {!isOwned && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="charge_to_owner" /> {t('المصروف على صاحب العربية (يتخصم من حسابه)')}
              </label>
            )}
            <SubmitButton>{t('إضافة المصروف')}</SubmitButton>
          </form>
        )}
      </Card>

      {!!sales.data?.length && (
        <Card title={t('المبيعات')} className="mt-6">
          <Table head={[t('التاريخ'), t('العميل'), t('النوع'), t('السعر'), t('الحالة')]}>
            {(sales.data ?? []).map((s) => (
              <tr key={s.id}>
                <Td>
                  <Link href={`/sales/${s.id}`} className="text-brand-700">
                    {fmtDate(s.sale_date)}
                  </Link>
                </Td>
                <Td>{(s.customer as { name: string }).name}</Td>
                <Td>{t(saleTypeLabel[s.sale_type])}</Td>
                <Td>
                  <Money v={s.sale_price} />
                </Td>
                <Td>
                  <Badge tone={docStatusTone[s.status]}>{t(docStatusLabel[s.status])}</Badge>
                </Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title={t('تعديل البيانات')}>
          {canEditCar ? (
            <form action={updateCar} className="grid gap-4 sm:grid-cols-2">
              {hid}
              <Field label={t('السعر المطلوب')}>
                <input name="asking_price" type="number" step="0.01" defaultValue={car.asking_price ?? ''} className={inputCls} />
              </Field>
              <Field label={t('أقل سعر')}>
                <input name="min_price" type="number" step="0.01" defaultValue={car.min_price ?? ''} className={inputCls} />
              </Field>
              <Field label={t('رقم اللوحة')}>
                <input name="plate_no" defaultValue={car.plate_no ?? ''} className={inputCls} />
              </Field>
              <Field label={t('اللون')}>
                <input name="color" defaultValue={car.color ?? ''} className={inputCls} />
              </Field>
              <Field label={t('الكيلومترات')}>
                <input name="mileage_km" type="number" defaultValue={car.mileage_km ?? ''} className={inputCls} />
              </Field>
              <Field label={t('الضمان لحد')}>
                <input name="warranty_until" type="date" defaultValue={car.warranty_until ?? ''} className={inputCls} />
              </Field>
              <div className="sm:col-span-2">
                <Field label={t('ملاحظات')}>
                  <textarea name="notes" rows={2} defaultValue={car.notes ?? ''} className={inputCls} />
                </Field>
              </div>
              <div>
                <SubmitButton variant="secondary">{t('حفظ')}</SubmitButton>
              </div>
            </form>
          ) : (
            <p className="text-sm text-gray-500">{t('عرض فقط.')}</p>
          )}
        </Card>
        <Card title={t('سجل الحالة والحجوزات')}>
          <ul className="space-y-2 text-sm">
            {(history.data ?? []).map((h) => (
              <li key={h.id} className="flex justify-between gap-2">
                <span>
                  {h.from_status ? `${t(carStatusLabel[h.from_status])} ← ` : ''}
                  {t(carStatusLabel[h.to_status])}
                </span>
                <span className="text-gray-500">{fmtDate(h.changed_at)}</span>
              </li>
            ))}
            {(reservations.data ?? [])
              .filter((r) => r.status !== 'active')
              .map((r) => (
                <li key={r.id} className="flex justify-between gap-2 text-gray-600">
                  <span>
                    {t('حجز')} {(r.party as { name: string }).name} {t('بـ')} {fmtMoney(r.amount)}: {t(reservationStatusLabel[r.status])}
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
