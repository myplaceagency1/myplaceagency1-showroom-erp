'use client'

import { useRef } from 'react'
import { useT } from './i18n-client'
import { NavIcon } from './nav-icon'
import { SubmitButton } from './submit'
import { addActivity } from '@/app/(app)/crm/actions'

const RESULTS: [string, string][] = [
  ['answered', 'رد'],
  ['no_answer', 'ما ردش'],
  ['busy', 'مشغول / قفل'],
  ['wrong_number', 'رقم غلط'],
]
const INTERESTS: [string, string, string][] = [
  ['very_interested', 'مهتم جدًا', 'peer-checked:bg-green-600'],
  ['interested', 'مهتم', 'peer-checked:bg-brand-600'],
  ['thinking', 'محتاج يفكر', 'peer-checked:bg-amber-500'],
  ['not_interested', 'مش مهتم', 'peer-checked:bg-red-600'],
]

/** زرار اتصال: بيفتح الموبايل يتصل، وبعدها نافذة صغيرة يسجل فيها البائع نتيجة المكالمة */
export function QuickCall({ leadId, phone, name, back, followUp, compact = false }: { leadId: string; phone: string | null; name: string; back: string; followUp?: string | null; compact?: boolean }) {
  const t = useT()
  const dlg = useRef<HTMLDialogElement>(null)
  const chip = 'cursor-pointer rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-center transition peer-checked:border-transparent peer-checked:text-white'
  return (
    <>
      <a
        href={phone ? `tel:${phone}` : undefined}
        onClick={() => setTimeout(() => dlg.current?.showModal(), phone ? 600 : 0)}
        className={
          compact
            ? 'grid h-7 w-7 place-items-center rounded-full bg-green-50 text-green-700 hover:bg-green-100'
            : 'inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700'
        }
        title={t('اتصل وسجّل المكالمة')}
      >
        <NavIcon name="phone" className="h-4 w-4" />
        {!compact && t('اتصل')}
      </a>
      <dialog ref={dlg} className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 text-gray-900 shadow-2xl backdrop:bg-black/40">
        <form action={addActivity} className="space-y-4 p-5" onSubmit={() => setTimeout(() => dlg.current?.close(), 50)}>
          <input type="hidden" name="lead_id" value={leadId} />
          <input type="hidden" name="kind" value="call" />
          <input type="hidden" name="back" value={back} />
          <div className="flex items-start justify-between">
            <div>
              <div className="font-bold">{t('نتيجة المكالمة')}</div>
              <div className="text-sm text-gray-500">
                {name} {phone && <span dir="ltr">· {phone}</span>}
              </div>
            </div>
            <button type="button" onClick={() => dlg.current?.close()} className="rounded-lg px-2 text-gray-500 hover:bg-gray-100" aria-label={t('إغلاق')}>
              <NavIcon name="close" className="h-4 w-4" />
            </button>
          </div>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">{t('حصل إيه؟')}</legend>
            <div className="grid grid-cols-2 gap-2">
              {RESULTS.map(([v, l], i) => (
                <label key={v}>
                  <input type="radio" name="result" value={v} defaultChecked={i === 0} className="peer sr-only" />
                  <span className={`${chip} block peer-checked:bg-gray-900`}>{t(l)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">{t('العميل مهتم؟')} <span className="text-xs text-gray-400">({t('لو رد')})</span></legend>
            <div className="grid grid-cols-2 gap-2">
              {INTERESTS.map(([v, l, c]) => (
                <label key={v}>
                  <input type="radio" name="interest" value={v} className="peer sr-only" />
                  <span className={`${chip} block ${c}`}>{t(l)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <input name="notes" placeholder={t('ملاحظة سريعة (اختياري)')} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" />
          <label className="block text-sm">
            <span className="mb-1 block text-gray-600">{t('المتابعة الجاية')}</span>
            <input name="next_follow_up" type="date" defaultValue={followUp ?? ''} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" />
          </label>
          <SubmitButton className="w-full">{t('حفظ المكالمة')}</SubmitButton>
        </form>
      </dialog>
    </>
  )
}
