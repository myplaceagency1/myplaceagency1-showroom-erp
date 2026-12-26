'use client'

import { Children, cloneElement, isValidElement, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { NavIcon } from './nav-icon'
import { downloadXlsx, pageTitle } from '@/lib/export-xlsx'

type Labels = { search: string; empty: string; noMatch: string; more: string; count: string; excel: string }

const PAGE = 50
// أرقام زي 1,250,000 أو -3.5 أو 12/03/2026
const num = (s: string) => {
  const c = s.replace(/[,\s٬]/g, '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  return /^-?\d+(\.\d+)?$/.test(c) ? Number(c) : null
}

/**
 * جدول بيدعم البحث والترتيب بالضغط على العنوان وعرض 50 صف في المرة.
 * الصفوف نفسها بتترسم على السيرفر، وهنا بنرتبها ونفلترها بس.
 */
export function DataTable({ head, children, labels, emptyAction }: { head: string[]; children: React.ReactNode; labels: Labels; emptyAction?: React.ReactNode }) {
  const rows = useMemo(() => Children.toArray(children).filter(isValidElement), [children])
  const body = useRef<HTMLTableSectionElement>(null)
  const [texts, setTexts] = useState<string[][]>([])
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null)
  const [limit, setLimit] = useState(PAGE)

  // بنقرا النص من الصفوف بعد ما تترسم أول مرة (مرتبين حسب data-i)
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    const map: string[][] = []
    el.querySelectorAll<HTMLTableRowElement>(':scope > tr[data-i]').forEach((tr) => {
      map[Number(tr.dataset.i)] = [...tr.cells].map((c) => (c.textContent ?? '').trim())
    })
    if (map.length) setTexts(map)
  }, [rows])

  // عنوان كل خانة علشان شكل الكروت على الموبايل؛ بعد كل رسم لأن الفرز والبحث بيغيروا الصفوف
  useLayoutEffect(() => {
    body.current?.querySelectorAll<HTMLTableRowElement>(':scope > tr').forEach((tr) => {
      ;[...tr.cells].forEach((c, i) => {
        if (head[i]) c.dataset.label = head[i]
      })
    })
  })

  const order = useMemo(() => {
    let idx = rows.map((_, i) => i)
    const needle = q.trim().toLowerCase()
    if (needle && texts.length) idx = idx.filter((i) => (texts[i] ?? []).join(' ').toLowerCase().includes(needle))
    if (sort && texts.length) {
      const { col, dir } = sort
      idx = [...idx].sort((a, b) => {
        const x = texts[a]?.[col] ?? ''
        const y = texts[b]?.[col] ?? ''
        const nx = num(x)
        const ny = num(y)
        if (nx !== null && ny !== null) return (nx - ny) * dir
        return x.localeCompare(y, 'ar') * dir
      })
    }
    return idx
  }, [rows, q, sort, texts])

  const visible = order.slice(0, limit)
  const tools = rows.length > 8 && texts.length > 0
  const [busy, setBusy] = useState(false)
  const exportRows = async () => {
    setBusy(true)
    try {
      await downloadXlsx(head, order.map((i) => texts[i] ?? []), pageTitle())
    } finally {
      setBusy(false)
    }
  }

  if (rows.length === 0)
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-gray-100 text-gray-400">
          <NavIcon name="inbox" />
        </span>
        <p className="text-sm text-gray-500">{labels.empty}</p>
        {emptyAction}
      </div>
    )

  return (
    <div>
      {texts.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
          {tools ? (
          <label className="relative block w-full max-w-xs">
            <NavIcon name="search" className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setLimit(PAGE)
              }}
              placeholder={labels.search}
              className="w-full rounded-lg border border-gray-300 bg-white py-2 ps-9 pe-3 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
            />
          </label>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-3">
            {tools && <span className="text-xs text-gray-500 tabular-nums">{labels.count.replace('{0}', String(order.length)).replace('{1}', String(rows.length))}</span>}
            <button
              type="button"
              onClick={exportRows}
              disabled={busy || order.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
            >
              <NavIcon name="excel" className="h-4 w-4 text-green-700" />
              {labels.excel}
            </button>
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="cards w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-gray-500">
              {head.map((h, col) => {
                const active = sort?.col === col
                return (
                  <th key={col} className="whitespace-nowrap px-3 py-2 text-start font-medium" aria-sort={active ? (sort!.dir === 1 ? 'ascending' : 'descending') : undefined}>
                    {h && tools ? (
                      <button
                        type="button"
                        className={`group inline-flex items-center gap-1 hover:text-gray-900 ${active ? 'text-gray-900' : ''}`}
                        onClick={() => setSort(active ? (sort!.dir === 1 ? { col, dir: -1 } : null) : { col, dir: 1 })}
                      >
                        {h}
                        <NavIcon
                          name={active ? (sort!.dir === 1 ? 'sortUp' : 'sortDown') : 'sort'}
                          className={`h-3.5 w-3.5 ${active ? '' : 'opacity-0 group-hover:opacity-60'}`}
                        />
                      </button>
                    ) : (
                      h
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody ref={body} className="divide-y divide-gray-100">
            {(texts.length ? visible : rows.map((_, i) => i)).map((i) => {
              const el = rows[i] as React.ReactElement<Record<string, unknown>>
              return typeof el.type === 'string' ? cloneElement(el, { 'data-i': i }) : el
            })}
          </tbody>
        </table>
      </div>
      {texts.length > 0 && order.length === 0 && <p className="py-8 text-center text-sm text-gray-500">{labels.noMatch}</p>}
      {order.length > limit && (
        <div className="mt-3 text-center print:hidden">
          <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-50">
            {labels.more.replace('{0}', String(order.length - limit))}
          </button>
        </div>
      )}
    </div>
  )
}
