import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getT, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, Money, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { fmtDate } from '@/lib/format'
import { importFlow, importStatusLabel, importStatusTone } from '@/lib/labels'
import { ImportOrderForm } from '../form'
import { linkImportCar, setImportStatus, updateImportOrder } from '../actions'
import { importTotals } from '../cost'

export default async function ImportOrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const t = await getT()
  const { id } = await params
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  const { data: o } = await supabase
    .from('import_orders')
    .select('*, customer:parties!import_orders_tenant_id_customer_party_id_fkey(id, name, phone), car:cars!import_orders_tenant_id_car_id_fkey(id, make, model, status)')
    .eq('tenant_id', tenantId)
    .eq('id', id)
    .maybeSingle()
  if (!o) notFound()
  const [{ data: events }, { data: cars }] = await Promise.all([
    supabase.from('import_order_events').select('status, notes, at').eq('order_id', id).order('at', { ascending: false }),
    supabase.from('cars').select('id, make, model, model_year, vin').eq('tenant_id', tenantId).in('status', ['draft', 'available', 'reserved']).ilike('make', `%${o.make}%`).limit(50),
  ])
  const c = importTotals(o)
  const canEdit = allow('cars', 'edit')
  const step = importFlow.indexOf(o.status as (typeof importFlow)[number])
  const customer = o.customer as { id: string; name: string; phone: string | null } | null
  const car = o.car as { id: string; make: string; model: string; status: string } | null

  return (
    <>
      <PageHeader
        title={`#${o.order_no} · ${o.make} ${o.model} ${o.trim ?? ''} ${o.model_year ?? ''}`}
        subtitle={customer ? `${t('العميل')}: ${customer.name}` : undefined}
        actions={
          <>
            <Badge tone={importStatusTone[o.status]}>{tm(t, importStatusLabel)[o.status]}</Badge>
            {customer && allow('payments', 'create') && (
              <LinkButton href={`/payments/new?direction=in&party=${customer.id}`} variant="secondary">
                {t('تسجيل عربون / دفعة')}
              </LinkButton>
            )}
          </>
        }
      />
      <Flash sp={sp} />

      {/* مراحل الطلب */}
      <div className="mb-6 overflow-x-auto rounded-xl border border-gray-200 bg-white p-4">
        <ol className="flex min-w-max items-center gap-2 text-xs">
          {importFlow.map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              <span
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium ${
                  o.status === 'cancelled' ? 'bg-gray-100 text-gray-400' : i < step ? 'bg-green-50 text-green-700' : i === step ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-500'
                }`}
              >
                {i < step && o.status !== 'cancelled' ? '✓' : i + 1} {tm(t, importStatusLabel)[s]}
              </span>
              {i < importFlow.length - 1 && <span className="text-gray-300">—</span>}
            </li>
          ))}
        </ol>
        {canEdit && o.status !== 'delivered' && o.status !== 'cancelled' && (
          <form action={setImportStatus} className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
            <input type="hidden" name="id" value={o.id} />
            <select name="status" defaultValue={importFlow[Math.min(step + 1, importFlow.length - 1)]} className={`${inputCls} w-auto`}>
              {[...importFlow, 'cancelled'].map((s) => (
                <option key={s} value={s}>
                  {tm(t, importStatusLabel)[s]}
                </option>
              ))}
            </select>
            <input name="note" placeholder={t('ملاحظة (اختياري): رقم الحاوية، تاريخ الوصول…')} className={`${inputCls} min-w-64 flex-1`} />
            <SubmitButton>{t('تحديث الحالة')}</SubmitButton>
          </form>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6">
          <Card title={t('التكلفة والربح')}>
            <dl className="space-y-2 text-sm">
              {(
                [
                  [`${t('سعر الشراء')} (${o.purchase_price_fc ?? 0} ${o.currency} × ${o.fx_rate ?? '—'})`, c.purchase],
                  [t('الشحن'), o.shipping_cost],
                  [t('الجمارك والضرايب'), o.customs_cost],
                  [t('التخليص'), o.clearance_cost],
                  [t('مصاريف تانية'), o.other_costs],
                ] as [string, number | null][]
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-gray-500">{k}</dt>
                  <dd>{v ? <Money v={v} /> : '—'}</dd>
                </div>
              ))}
              <div className="flex justify-between border-t border-gray-100 pt-2 font-semibold">
                <dt>{t('التكلفة الكلية')}</dt>
                <dd>
                  <Money v={c.total} />
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">{t('السعر المتفق عليه')}</dt>
                <dd>{o.sale_price ? <Money v={o.sale_price} /> : '—'}</dd>
              </div>
              <div className={`flex justify-between font-bold ${(c.profit ?? 0) < 0 ? 'text-red-700' : 'text-green-700'}`}>
                <dt>{t('الربح المتوقع')}</dt>
                <dd>{c.profit != null ? <Money v={c.profit} /> : '—'}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-gray-500">{t('الأرقام دي للمتابعة. الفلوس نفسها بتتسجل بسندات القبض والصرف، والعربية لما توصل بتدخل المخزون كشراء عادي.')}</p>
          </Card>

          <Card title={t('العربية في المخزون')}>
            {car ? (
              <Link href={`/cars/${car.id}`} className="text-brand-700 hover:underline">
                {car.make} {car.model}
              </Link>
            ) : canEdit ? (
              <div className="space-y-3 text-sm">
                <p className="text-gray-600">{t('لما العربية توصل، سجّلها في المخزون وبعدين اربطها بالطلب.')}</p>
                <LinkButton href="/cars/new" variant="secondary">
                  {t('تسجيل العربية في المخزون')}
                </LinkButton>
                {!!cars?.length && (
                  <form action={linkImportCar} className="flex gap-2">
                    <input type="hidden" name="id" value={o.id} />
                    <select name="car_id" required className={inputCls}>
                      {cars.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.make} {x.model} {x.model_year ?? ''} {x.vin ? `· ${x.vin}` : ''}
                        </option>
                      ))}
                    </select>
                    <SubmitButton variant="secondary">{t('ربط')}</SubmitButton>
                  </form>
                )}
              </div>
            ) : (
              '—'
            )}
          </Card>

          <Card title={t('سجل الطلب')}>
            <ol className="space-y-2 text-sm">
              {(events ?? []).map((e, i) => (
                <li key={i} className="flex gap-2">
                  <Badge tone={importStatusTone[e.status]}>{tm(t, importStatusLabel)[e.status]}</Badge>
                  <span className="flex-1 text-gray-600">{e.notes}</span>
                  <span className="text-xs text-gray-400">{fmtDate(e.at)}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
        {canEdit && (
          <Card title={t('بيانات الطلب')} className="xl:col-span-2">
            <ImportOrderForm action={updateImportOrder} d={o} submit="حفظ التعديلات" />
          </Card>
        )}
      </div>
    </>
  )
}
