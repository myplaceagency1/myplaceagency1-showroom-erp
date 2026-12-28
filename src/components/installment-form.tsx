'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useT } from '@/components/i18n-client'
import { buildRows, flatMarkup, intervals, plusMonths, sumRows, type Row } from '@/lib/installments'

const cls = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100'
const money = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n || 0)

function F({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}
    </label>
  )
}

/** شروط التقسيط وجدوله قبل الحفظ. السعر والبدل والتاريخ بيتقروا من باقي فورم البيع. */
export function InstallmentForm({ today }: { today: string }) {
  const t = useT()
  const root = useRef<HTMLDivElement>(null)
  const check = useRef<HTMLInputElement>(null)
  const [sale, setSale] = useState({ price: 0, trade: 0, date: today })
  const [method, setMethod] = useState<'flat' | 'agreed'>('flat')
  const [down, setDown] = useState('')
  const [rate, setRate] = useState('')
  const [agreed, setAgreed] = useState('')
  const [count, setCount] = useState('12')
  const [interval, setIntervalM] = useState('1')
  const [first, setFirst] = useState(plusMonths(today, 1))
  const [edited, setEdited] = useState<Row[] | null>(null)

  useEffect(() => {
    const form = root.current?.closest('form')
    if (!form) return
    const read = () => {
      const v = (n: string) => (form.elements.namedItem(n) as HTMLInputElement | null)?.value ?? ''
      setSale((old) => {
        const next = { price: Number(v('sale_price')) || 0, trade: Number(v('ti_value')) || 0, date: v('sale_date') || today }
        return old.price === next.price && old.trade === next.trade && old.date === next.date ? old : next
      })
    }
    read()
    form.addEventListener('input', read)
    return () => form.removeEventListener('input', read)
  }, [today])

  const principal = Math.round((sale.price - sale.trade - (Number(down) || 0)) * 100) / 100
  const n = Number(count)
  const markup = method === 'flat' ? flatMarkup(principal, Number(rate) || 0, n || 0, Number(interval)) : Math.round((Number(agreed) - sale.price) * 100) / 100
  const total = Math.round((principal + markup) * 100) / 100
  const auto = useMemo(() => (principal > 0 && markup >= 0 ? buildRows(total, n, first, Number(interval)) : []), [principal, markup, total, n, first, interval])
  // أي تغيير في الشروط بيرجّع الجدول المحسوب
  useEffect(() => setEdited(null), [auto])
  const rows = edited ?? auto
  const diff = Math.round((total - sumRows(rows)) * 100) / 100

  const problem = !(sale.price > 0)
    ? 'اكتب سعر البيع الأول'
    : principal <= 0
      ? 'المقدم والبدل لازم يكونوا أقل من سعر البيع'
      : markup < 0
        ? 'سعر التقسيط لازم ما يقلش عن سعر البيع'
        : !rows.length
          ? 'راجع عدد الأقساط وأول ميعاد'
          : rows.some((r, i) => !r.due || !(r.amount > 0) || r.due < (i ? rows[i - 1].due : sale.date))
            ? 'مواعيد الأقساط لازم تكون مترتبة وبعد تاريخ البيع'
            : diff !== 0
              ? 'مجموع الأقساط مش مطابق للمبلغ المطلوب'
              : ''
  useEffect(() => check.current?.setCustomValidity(problem ? t(problem) : ''), [problem, t])

  const edit = (i: number, patch: Partial<Row>) => setEdited(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)))

  return (
    <div ref={root} className="space-y-5">
      <p className="text-sm text-gray-500">{t('المعرض هو اللي بيقسّط للعميل ويتابع التحصيل، من غير بنك.')}</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <F label={t('طريقة حساب الزيادة')}>
          <select name="inst_method" value={method} onChange={(e) => setMethod(e.target.value as 'flat' | 'agreed')} className={cls}>
            <option value="flat">{t('نسبة سنوية ثابتة')}</option>
            <option value="agreed">{t('سعر تقسيط متفق عليه')}</option>
          </select>
        </F>
        {method === 'flat' ? (
          <F label={t('النسبة السنوية %')} hint={t('على المتبقي بعد المقدم والبدل')}>
            <input name="inst_rate" type="number" min={0} max={200} step="0.01" required value={rate} onChange={(e) => setRate(e.target.value)} className={cls} />
          </F>
        ) : (
          <F label={t('السعر النهائي بالتقسيط')} hint={t('شامل المقدم والبدل')}>
            <input name="inst_agreed" type="number" min={0} step="0.01" required value={agreed} onChange={(e) => setAgreed(e.target.value)} className={cls} />
          </F>
        )}
        <F label={t('المقدم')} hint={t('شامل العربون لو العربية محجوزة')}>
          <input name="inst_down" type="number" min={0} step="0.01" value={down} onChange={(e) => setDown(e.target.value)} className={cls} />
        </F>
        <F label={t('عدد الأقساط')}>
          <input ref={check} type="number" min={1} max={120} required value={count} onChange={(e) => setCount(e.target.value)} className={cls} />
        </F>
        <F label={t('المدة بين الأقساط')}>
          <select name="inst_interval" value={interval} onChange={(e) => setIntervalM(e.target.value)} className={cls}>
            {Object.entries(intervals).map(([k, l]) => (
              <option key={k} value={k}>{t(l)}</option>
            ))}
          </select>
        </F>
        <F label={t('ميعاد أول قسط')}>
          <input type="date" required value={first} onChange={(e) => setFirst(e.target.value)} className={cls} />
        </F>
      </div>

      <input type="hidden" name="inst_rows" value={JSON.stringify(rows)} />
      {problem && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{t(problem)}{diff !== 0 && rows.length > 0 && principal > 0 ? ` (${money(diff)})` : ''}</p>}

      {rows.length > 0 && (
        <div className="rounded-xl border border-gray-200">
          <dl className="grid grid-cols-2 gap-3 border-b border-gray-200 p-4 text-sm sm:grid-cols-4">
            {([['المتبقي بعد المقدم', principal], ['زيادة التقسيط', markup], ['إجمالي الأقساط', total], ['القسط', rows[0].amount]] as const).map(([k, v]) => (
              <div key={k}>
                <dt className="text-gray-500">{t(k)}</dt>
                <dd className="font-semibold tabular-nums">{money(v)}</dd>
              </div>
            ))}
          </dl>
          <details open={rows.length <= 12} className="p-4">
            <summary className="cursor-pointer text-sm font-semibold">{t('جدول الأقساط (تقدر تعدّل أي ميعاد أو مبلغ)')}</summary>
            <ol className="mt-3 max-h-96 space-y-2 overflow-y-auto">
              {rows.map((r, i) => (
                <li key={i} className="grid grid-cols-[2rem_1fr_1fr] items-center gap-2 text-sm">
                  <span className="text-gray-500 tabular-nums">{i + 1}</span>
                  <input type="date" aria-label={`${t('الاستحقاق')} ${i + 1}`} value={r.due} onChange={(e) => edit(i, { due: e.target.value })} className={cls} />
                  <input type="number" step="0.01" min={0.01} aria-label={`${t('المبلغ')} ${i + 1}`} value={r.amount || ''} onChange={(e) => edit(i, { amount: Number(e.target.value) })} className={cls} />
                </li>
              ))}
            </ol>
            {edited && (
              <button type="button" onClick={() => setEdited(null)} className="mt-3 text-sm font-semibold text-brand-700">{t('رجّع الجدول المحسوب')}</button>
            )}
          </details>
        </div>
      )}

      <fieldset>
        <legend className="mb-3 text-sm font-semibold">{t('الضامن (اختياري)')}</legend>
        <div className="grid gap-4 sm:grid-cols-4">
          <F label={t('الاسم')}><input name="g_name" maxLength={120} className={cls} /></F>
          <F label={t('التليفون')}><input name="g_phone" maxLength={30} dir="ltr" className={cls} /></F>
          <F label={t('الرقم القومي')}><input name="g_nid" maxLength={30} dir="ltr" className={cls} /></F>
          <F label={t('العنوان')}><input name="g_address" maxLength={300} className={cls} /></F>
        </div>
      </fieldset>
    </div>
  )
}
