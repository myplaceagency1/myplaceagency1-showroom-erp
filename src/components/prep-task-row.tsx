import { getT } from '@/lib/i18n'
import { Badge, Money } from './ui'
import { fmtDate } from '@/lib/format'
import { prepStatus } from '@/lib/car-cycle'
import { setPrepStatus } from '@/app/(app)/cars/cycle-actions'

export type PrepTask = { id: string; car_id: string; title: string; assignee: string | null; due_date: string | null; est_cost: number | null; status: keyof typeof prepStatus }

export async function PrepTaskRow({ task: x, person, today, canEdit, back, car }: { task: PrepTask; person?: string; today: string; canEdit: boolean; back?: string; car?: React.ReactNode }) {
  const t = await getT()
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm">
      <div className="min-w-0">
        <div className="font-semibold">{x.title}</div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
          {car}
          {person && <span>{person}</span>}
          {x.est_cost != null && <span>{t('تكلفة متوقعة')} <Money v={x.est_cost} /></span>}
          {x.due_date && <Badge tone={x.status !== 'done' && x.due_date < today ? 'red' : 'gray'}>{fmtDate(x.due_date)}</Badge>}
          <Badge tone={x.status === 'done' ? 'green' : x.status === 'doing' ? 'amber' : 'gray'}>{t(prepStatus[x.status])}</Badge>
        </div>
      </div>
      {canEdit && (
        <div className="flex gap-3">
          {Object.entries(prepStatus).filter(([s]) => s !== x.status).map(([s, l]) => (
            <form key={s} action={setPrepStatus}>
              <input type="hidden" name="id" value={x.id} />
              <input type="hidden" name="car_id" value={x.car_id} />
              {back && <input type="hidden" name="back" value={back} />}
              <input type="hidden" name="status" value={s} />
              <button className="min-h-10 text-xs font-semibold text-brand-700">{t(l)}</button>
            </form>
          ))}
        </div>
      )}
    </li>
  )
}
