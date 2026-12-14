import { getT, tm, tf } from '@/lib/i18n'
import Link from 'next/link'
import { BrandLogo, hasBrandLogo } from '@/components/brand-logo'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { carStatusLabel, carStatusTone, conditionLabel, ownershipLabel } from '@/lib/labels'

export default async function CarsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId } = await getContext()
  let q = supabase
    .from('cars')
    .select('id, make, model, trim, model_year, condition, vin, plate_no, color, mileage_km, ownership, status, asking_price, parties:parties!cars_tenant_id_owner_party_id_fkey(name)')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(300)
  const status = sp.status ?? 'stock'
  if (status === 'stock') q = q.in('status', ['draft', 'available', 'reserved', 'in_maintenance'])
  else if (status !== 'all') q = q.eq('status', status)
  if (sp.ownership) q = q.eq('ownership', sp.ownership)
  const term = sp.q?.replace(/[,()%*]/g, ' ').trim()
  if (term) q = q.or(`make.ilike.*${term}*,model.ilike.*${term}*,vin.ilike.*${term}*,plate_no.ilike.*${term}*`)
  const { data: cars } = await q

  const ids = (cars ?? []).map((c) => c.id)
  const { data: prof } = ids.length
    ? await supabase.from('car_profitability').select('car_id, cost_in_stock').in('car_id', ids)
    : { data: [] }
  const cost = new Map((prof ?? []).map((p) => [p.car_id, p.cost_in_stock]))

  return (
    <>
      <PageHeader
        title={t('مخزون السيارات')}
        subtitle={tf(t, '{0} عربية', cars?.length ?? 0)}
        actions={<LinkButton href="/cars/new">{t('عربية جديدة')}</LinkButton>}
      />
      <Flash sp={sp} />
      <Card>
        <form className="mb-4 flex flex-wrap gap-2">
          <input name="q" defaultValue={sp.q} placeholder={t('ماركة، موديل، شاسيه، لوحة')} className={`${inputCls} max-w-xs`} />
          <select name="status" defaultValue={status} className={`${inputCls} max-w-[11rem]`}>
            <option value="stock">{t('في المخزون')}</option>
            <option value="all">{t('الكل')}</option>
            {Object.entries(tm(t, carStatusLabel)).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <select name="ownership" defaultValue={sp.ownership ?? ''} className={`${inputCls} max-w-[10rem]`}>
            <option value="">{t('كل الملكيات')}</option>
            <option value="owned">{t('ملك المعرض')}</option>
            <option value="consignment">{t('أمانة')}</option>
          </select>
          <button className="rounded-lg border border-gray-300 px-4 text-sm">{t('عرض')}</button>
        </form>
        <Table head={[t('العربية'), t('الشاسيه'), t('الحالة'), t('الملكية'), t('الكيلومترات'), t('التكلفة'), t('السعر المطلوب')]} empty={!cars?.length}>
          {(cars ?? []).map((c) => {
            const owner = c.parties as unknown as { name: string } | null
            return (
              <tr key={c.id} className="hover:bg-gray-50">
                <Td>
                  <Link href={`/cars/${c.id}`} className="inline-flex items-center gap-2 font-semibold text-brand-700">
                    {hasBrandLogo(c.make) && <BrandLogo nameEn={c.make} className="h-7 w-8 p-1" />}
                    {c.make} {c.model} {c.trim ?? ''} {c.model_year ?? ''}
                  </Link>
                  <div className="text-xs text-gray-500">
                    {t(conditionLabel[c.condition])}
                    {c.color ? ` · ${c.color}` : ''}
                  </div>
                </Td>
                <Td className="font-mono text-xs">{c.vin}</Td>
                <Td>
                  <Badge tone={carStatusTone[c.status]}>{t(carStatusLabel[c.status])}</Badge>
                </Td>
                <Td>
                  {t(ownershipLabel[c.ownership])}
                  {owner && <div className="text-xs text-gray-500">{owner.name}</div>}
                </Td>
                <Td>{c.mileage_km != null ? <Money v={c.mileage_km} /> : '—'}</Td>
                <Td>{c.ownership === 'owned' ? <Money v={cost.get(c.id)} /> : '—'}</Td>
                <Td>{c.asking_price ? <Money v={c.asking_price} /> : '—'}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
