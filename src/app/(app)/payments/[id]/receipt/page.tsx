import { notFound } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Money } from '@/components/ui'
import { DocSheet, Rows } from '@/components/doc-sheet'
import { methodLabel } from '@/lib/labels'
import { fmtDate } from '@/lib/format'
import type { InstallmentRow } from '@/lib/installments'

/** إيصال استلام نقدية: للمبالغ المرحّلة وغير المعكوسة بس */
export default async function PaymentReceipt({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT()
  const { id } = await params
  const { supabase, tenantId } = await getContext()
  const [{ data: p }, { data: tenant }] = await Promise.all([
    supabase.from('payments').select('*, party:parties!payments_tenant_id_party_id_fkey(name, phone, national_id)').eq('id', id).eq('tenant_id', tenantId).eq('direction', 'in').single(),
    supabase.from('tenants').select('name, commercial_register, tax_card').eq('id', tenantId).single(),
  ])
  if (!p) notFound()
  const party = p.party as { name: string; phone: string | null; national_id: string | null } | null
  const [{ data: sale }, { data: inst }, { count: reversed }] = await Promise.all([
    p.sale_id ? supabase.from('sales').select('sale_type, car:cars!sales_tenant_id_car_id_fkey(make, model, model_year, vin)').eq('id', p.sale_id).single() : Promise.resolve({ data: null }),
    p.sale_id ? supabase.rpc('installment_rows', { p_tenant: tenantId, p_sale: p.sale_id }) : Promise.resolve({ data: null }),
    p.journal_entry_id ? supabase.from('journal_entries').select('id', { count: 'exact', head: true }).eq('reverses_entry_id', p.journal_entry_id) : Promise.resolve({ count: 0 }),
  ])
  const valid = p.status === 'posted' && !reversed
  const car = sale?.car as unknown as { make: string; model: string; model_year: number | null; vin: string } | undefined
  const rows = (inst ?? []) as InstallmentRow[]
  const next = rows.find((r) => Number(r.remaining) > 0)
  return (
    <DocSheet tenant={tenant} title="إيصال استلام نقدية" no={id.slice(0, 8).toUpperCase()} date={p.payment_date} back={p.sale_id ? `/sales/${p.sale_id}` : '/payments'} sign={['توقيع العميل', 'توقيع وختم المعرض']}>
      {!valid && <p className="mt-4 text-sm font-bold text-red-700">{t('المبلغ ده لسه ما اتأكدش أو اتلغى، الورقة دي مش إيصال استلام.')}</p>}
      <Rows rows={[
        ['استلمنا من', party?.name], ['الرقم القومي', party?.national_id], ['التليفون', party?.phone && <span dir="ltr">{party.phone}</span>],
        ['المبلغ المستلم', <Money key="a" v={p.amount} className="font-bold" />], ['طريقة الدفع', t(methodLabel[p.method])], ['رقم التحويل أو الإيصال', p.reference],
        ['السيارة', car && `${car.make} ${car.model} ${car.model_year ?? ''}`], ['رقم الشاسيه', car && <span dir="ltr">{car.vin}</span>],
        ['المتبقي من الأقساط', rows.length ? <Money key="r" v={rows.reduce((a, r) => a + Number(r.remaining), 0)} /> : null],
        ['ميعاد القسط الجاي', next && fmtDate(next.due_date)], ['البيان', p.notes],
      ]} />
    </DocSheet>
  )
}
