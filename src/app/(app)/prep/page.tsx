import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, PageHeader, Stat, Table, Td, type SP } from '@/components/ui'
import { PrepTaskRow, type PrepTask } from '@/components/prep-task-row'
import { fmtDate } from '@/lib/format'
import { todayLocal } from '@/lib/tz'
import type { InspectionItems } from '@/lib/car-cycle'

type Car = { id: string; make: string; model: string; model_year: number | null; vin: string }

export default async function Prep({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('cars')) redirect('/dashboard')
  const [{ data: carRows }, { data: insp }, { data: tasks }, { data: members }] = await Promise.all([
    supabase.from('cars').select('id, make, model, model_year, vin').eq('tenant_id', tenantId).in('status', ['draft', 'available', 'reserved', 'in_maintenance']).order('created_at', { ascending: false }).limit(500),
    supabase.from('car_inspections').select('car_id, inspected_on, items').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(1000),
    supabase.from('car_prep_tasks').select('*').eq('tenant_id', tenantId).neq('status', 'done').order('due_date', { nullsFirst: false }).limit(500),
    supabase.rpc('team_members', { p_tenant: tenantId }),
  ])
  const cars = (carRows ?? []) as Car[]
  const byId = new Map(cars.map((c) => [c.id, c]))
  const last = new Map<string, { inspected_on: string; items: InspectionItems }>()
  for (const i of insp ?? []) if (!last.has(i.car_id)) last.set(i.car_id, i as { inspected_on: string; items: InspectionItems })
  const open = ((tasks ?? []) as PrepTask[]).filter((x) => byId.has(x.car_id))
  const people = new Map(((members ?? []) as { user_id: string; full_name: string }[]).map((m) => [m.user_id, m.full_name]))
  const today = todayLocal()
  const name = (c: Car) => `${c.make} ${c.model} ${c.model_year ?? ''}`
  const sorted = [...cars].sort((a, b) => Number(last.has(a.id)) - Number(last.has(b.id)))

  return (
    <>
      <PageHeader title={t('الفحص والتجهيز')} subtitle={t('العربية بتتفحص أول ما تدخل، واللي محتاج شغل بيتحول لمهمة بمسؤول وميعاد')} />
      <Flash sp={sp} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label={t('لسه ما اتفحصتش')} value={cars.filter((c) => !last.has(c.id)).length} />
        <Stat label={t('مهام تجهيز مفتوحة')} value={open.length} />
        <Stat label={t('مهام متأخرة')} value={open.filter((x) => x.due_date && x.due_date < today).length} />
      </div>
      <Card title={t('مهام التجهيز')} className="mb-6">
        {open.length ? (
          <ul className="-my-3 divide-y divide-gray-100">
            {open.map((x) => (
              <PrepTaskRow key={x.id} task={x} today={today} back="/prep" canEdit={allow('cars', 'edit')} person={x.assignee ? people.get(x.assignee) : undefined} car={<Link href={`/cars/${x.car_id}/prep`} className="font-semibold text-brand-700">{name(byId.get(x.car_id)!)}</Link>} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-500">{t('مفيش مهام تجهيز مفتوحة')}</p>
        )}
      </Card>
      <Card title={t('عربيات المخزون')}>
        <Table head={[t('العربية'), t('الشاسيه'), t('آخر فحص'), t('النتيجة'), '']} empty={!cars.length}>
          {sorted.map((c) => {
            const i = last.get(c.id)
            const n = i ? Object.values(i.items).filter((x) => x.s === 'repair' || x.s === 'bad').length : 0
            return (
              <tr key={c.id}>
                <Td className="font-semibold">{name(c)}</Td>
                <Td className="font-mono text-xs">{c.vin}</Td>
                <Td>{i ? fmtDate(i.inspected_on) : '—'}</Td>
                <Td>{i ? <Badge tone={n ? 'amber' : 'green'}>{n ? `${n} ${t('محتاج شغل')}` : t('سليم')}</Badge> : <Badge>{t('لسه ما اتفحصتش')}</Badge>}</Td>
                <Td><Link href={`/cars/${c.id}/prep`} className="font-semibold text-brand-700">{t('افتح الفحص')}</Link></Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
