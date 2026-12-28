import Link from 'next/link'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { getT, tf, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, Money, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { dbError, flash, str } from '@/lib/form'
import { fmtDate } from '@/lib/format'
import { carStatusLabel, carStatusTone } from '@/lib/labels'
import { todayLocal } from '@/lib/tz'

async function returnToOwner(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const id = str(fd, 'id')!
  const { data, error } = await supabase
    .from('cars')
    .update({ status: 'returned_to_owner' })
    .eq('tenant_id', tenantId)
    .eq('id', id)
    .eq('ownership', 'consignment')
    .in('status', ['available', 'in_maintenance', 'draft'])
    .select('id')
  if (error) flash('/cars/consignment', 'error', dbError(error))
  if (!data?.length) flash('/cars/consignment', 'error', 'العربية محجوزة أو اتباعت، مينفعش ترجع')
  revalidatePath('/cars')
  flash('/cars/consignment', 'ok', 'العربية اترجعت لصاحبها')
}

type Car = {
  id: string
  make: string
  model: string
  model_year: number | null
  color: string | null
  plate_no: string | null
  status: string
  asking_price: number | null
  consignment_net_price: number | null
  consignment_received_at: string | null
  created_at: string
  owner_party_id: string | null
  owner: { id: string; name: string; phone: string | null } | null
}

export default async function ConsignmentPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('cars')) redirect('/dashboard')
  const show = sp.show === 'all' ? 'all' : sp.show === 'closed' ? 'closed' : 'in'
  let q = supabase
    .from('cars')
    .select(
      'id, make, model, model_year, color, plate_no, status, asking_price, consignment_net_price, consignment_received_at, created_at, owner_party_id, owner:parties!cars_tenant_id_owner_party_id_fkey(id, name, phone)',
    )
    .eq('tenant_id', tenantId)
    .eq('ownership', 'consignment')
    .order('consignment_received_at', { ascending: true, nullsFirst: false })
  if (show === 'in') q = q.in('status', ['available', 'reserved', 'in_maintenance', 'draft'])
  if (show === 'closed') q = q.in('status', ['sold', 'returned_to_owner'])
  if (sp.owner) q = q.eq('owner_party_id', sp.owner)
  const { data } = await q
  const cars = (data ?? []) as unknown as Car[]
  const today = todayLocal()
  const days = (c: Car) => Math.max(0, Math.round((Date.parse(today) - Date.parse(c.consignment_received_at ?? c.created_at.slice(0, 10))) / 86400000))
  const inStock = cars.filter((c) => c.status !== 'sold' && c.status !== 'returned_to_owner')
  const margin = (c: Car) => (c.asking_price ?? 0) - (c.consignment_net_price ?? 0)
  const owners = new Map<string, { name: string; n: number }>()
  for (const c of cars) if (c.owner) owners.set(c.owner.id, { name: c.owner.name, n: (owners.get(c.owner.id)?.n ?? 0) + 1 })
  const canEdit = allow('cars', 'edit')

  return (
    <>
      <PageHeader
        title={t('مخزون الأمانات')}
        subtitle={t('العربيات اللي في المعرض برسم البيع ومش ملك المعرض: حق صاحبها، وهامش المعرض، وبقالها قد إيه')}
        actions={allow('cars', 'create') && <LinkButton href="/cars/new?ownership=consignment">{t('استلام عربية أمانة')}</LinkButton>}
      />
      <Flash sp={sp} />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat icon="car" tone="blue" label={t('عربيات أمانة في المعرض')} value={inStock.length} hint={tf(t, 'من {0} صاحب', new Set(inStock.map((c) => c.owner_party_id)).size)} />
        <Stat icon="contacts" tone="amber" label={t('حق أصحابها لو اتباعت')} value={<Money v={inStock.reduce((s, c) => s + (c.consignment_net_price ?? 0), 0)} />} />
        <Stat icon="chart" tone="green" label={t('هامش المعرض المتوقع')} value={<Money v={inStock.reduce((s, c) => s + margin(c), 0)} />} hint={t('سعر العرض ناقص حق صاحبها')} />
        <Stat icon="clock" tone="red" label={t('أكتر من 60 يوم')} value={inStock.filter((c) => days(c) > 60).length} hint={t('كلم صاحبها: تقليل سعر أو ترجيع')} />
      </div>

      <form className="mb-4 flex flex-wrap gap-2">
        {(
          [
            ['in', 'في المعرض'],
            ['closed', 'اتباعت أو رجعت'],
            ['all', 'الكل'],
          ] as const
        ).map(([k, l]) => (
          <Link key={k} href={`/cars/consignment?show=${k}${sp.owner ? `&owner=${sp.owner}` : ''}`} className={`rounded-lg px-4 py-2 text-sm font-medium ${show === k ? 'bg-brand-600 text-white' : 'border border-gray-300 bg-white text-gray-600'}`}>
            {t(l)}
          </Link>
        ))}
        <input type="hidden" name="show" value={show} />
        <select name="owner" defaultValue={sp.owner ?? ''} className={`${inputCls} w-auto`}>
          <option value="">{t('كل أصحاب العربيات')}</option>
          {[...owners].map(([id, o]) => (
            <option key={id} value={id}>
              {o.name} ({o.n})
            </option>
          ))}
        </select>
        <button className="rounded-lg border border-gray-300 bg-white px-4 text-sm">{t('عرض')}</button>
      </form>

      <Card>
        <Table
          head={[t('العربية'), t('صاحبها'), t('الحالة'), t('حق صاحبها'), t('سعر العرض'), t('هامش المعرض'), t('استلمناها'), t('بقالها'), '']}
          empty={!cars.length}
        >
          {cars.map((c) => {
            const d = days(c)
            const open = c.status !== 'sold' && c.status !== 'returned_to_owner'
            return (
              <tr key={c.id}>
                <Td>
                  <Link href={`/cars/${c.id}`} className="font-medium text-brand-700 hover:underline">
                    {c.make} {c.model} {c.model_year ?? ''}
                  </Link>
                  <div className="text-xs text-gray-500">{[c.color, c.plate_no].filter(Boolean).join(' · ')}</div>
                </Td>
                <Td>
                  {c.owner ? (
                    <Link href={`/parties/${c.owner.id}`} className="hover:underline">
                      {c.owner.name}
                    </Link>
                  ) : (
                    '—'
                  )}
                  {c.owner?.phone && (
                    <div className="text-xs text-gray-500" dir="ltr">
                      {c.owner.phone}
                    </div>
                  )}
                </Td>
                <Td>
                  <Badge tone={carStatusTone[c.status]}>{tm(t, carStatusLabel)[c.status]}</Badge>
                </Td>
                <Td>{c.consignment_net_price ? <Money v={c.consignment_net_price} /> : '—'}</Td>
                <Td>{c.asking_price ? <Money v={c.asking_price} /> : '—'}</Td>
                <Td className={margin(c) < 0 ? 'text-red-700' : 'text-green-700'}>{c.asking_price ? <Money v={margin(c)} /> : '—'}</Td>
                <Td>{c.consignment_received_at ? fmtDate(c.consignment_received_at) : '—'}</Td>
                <Td className={open && d > 60 ? 'font-semibold text-red-700' : open && d > 30 ? 'text-amber-700' : ''}>{open ? tf(t, '{0} يوم', d) : '—'}</Td>
                <Td>
                  {open && canEdit && c.status !== 'reserved' && (
                    <form action={returnToOwner}>
                      <input type="hidden" name="id" value={c.id} />
                      <SubmitButton variant="secondary" confirm={t('ترجّع العربية لصاحبها وتطلع من المخزون؟')}>
                        {t('رجّعها لصاحبها')}
                      </SubmitButton>
                    </form>
                  )}
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
