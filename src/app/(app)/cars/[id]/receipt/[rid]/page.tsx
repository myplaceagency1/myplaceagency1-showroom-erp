import { notFound } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Money } from '@/components/ui'
import { DocSheet, Rows } from '@/components/doc-sheet'
import { fmtDate } from '@/lib/format'
import { reservationStatusLabel } from '@/lib/labels'

/** إيصال عربون حجز */
export default async function DepositReceipt({ params }: { params: Promise<{ id: string; rid: string }> }) {
  const t = await getT()
  const { id, rid } = await params
  const { supabase, tenantId } = await getContext()
  const [{ data: r }, { data: tenant }, { data: car }] = await Promise.all([
    supabase.from('reservations').select('*, party:parties!reservations_tenant_id_party_id_fkey(name, phone, national_id)').eq('id', rid).eq('car_id', id).eq('tenant_id', tenantId).single(),
    supabase.from('tenants').select('name, commercial_register, tax_card').eq('id', tenantId).single(),
    supabase.from('cars').select('make, model, model_year, vin, color').eq('id', id).eq('tenant_id', tenantId).single(),
  ])
  if (!r || !car) notFound()
  // الإيصال بيطلع بالمبلغ اللي اتقبض واترحّل فعلاً، مش بمبلغ الحجز
  const { data: pays } = await supabase.from('payments').select('amount').eq('reservation_id', rid).eq('direction', 'in').eq('status', 'posted')
  const received = (pays ?? []).reduce((a, x) => a + Number(x.amount), 0)
  const party = r.party as { name: string; phone: string | null; national_id: string | null }

  return (
    <DocSheet tenant={tenant} title="إيصال عربون" no={String(rid).slice(0, 8).toUpperCase()} date={r.reserved_at} back={`/cars/${id}`} sign={['توقيع العميل', 'توقيع وختم المعرض']}>
      {received === 0 && <p className="mt-4 text-sm font-bold text-red-700">{t('العربون لسه ما اتأكدش استلامه، الورقة دي مش إيصال استلام.')}</p>}
      <Rows rows={[[received > 0 ? 'استلمنا من' : 'العميل', party.name], ['الرقم القومي', party.national_id], ['التليفون', party.phone && <span dir="ltr">{party.phone}</span>], [received > 0 ? 'المبلغ المستلم' : 'مبلغ العربون', <Money key="a" v={received || r.amount} className="font-bold" />], ['عن حجز السيارة', `${car.make} ${car.model} ${car.model_year ?? ''} ${car.color ?? ''}`], ['رقم الشاسيه', car.vin && <span dir="ltr">{car.vin}</span>], ['الحجز لحد', r.expires_at ? fmtDate(r.expires_at) : null], ['حالة الحجز', t(reservationStatusLabel[r.status])], ['ملاحظات', r.notes]]} />
      <p className="mt-4 text-xs text-gray-600">{t('شروط استرداد العربون أو مصادرته حسب الاتفاق بين الطرفين.')}</p>
    </DocSheet>
  )
}
