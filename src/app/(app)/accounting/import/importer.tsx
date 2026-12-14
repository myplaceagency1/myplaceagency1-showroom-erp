'use client'

import { useMemo, useState, useTransition } from 'react'
import Papa from 'papaparse'
import { readSheet } from 'read-excel-file/browser'
import { useT } from '@/components/i18n-client'
import { postEntries, type EntryIn } from './actions'

type Line = { code: string; debit: string; credit: string; party: string; memo: string }
type Entry = { key: string; date: string; description: string; lines: Line[] }
const blank = (): Line => ({ code: '', debit: '', credit: '', party: '', memo: '' })
const today = () => new Date().toISOString().slice(0, 10)
const n = (v: string) => Number(String(v).replace(/,/g, '')) || 0

// أسماء الأعمدة المقبولة في الشيت
const COLS: Record<keyof Line | 'entry' | 'date' | 'description', string[]> = {
  entry: ['رقم القيد', 'القيد', 'entry', 'entry no', 'no'],
  date: ['التاريخ', 'date'],
  description: ['البيان', 'الوصف', 'description'],
  code: ['كود الحساب', 'الكود', 'رقم الحساب', 'code', 'account', 'account code'],
  debit: ['مدين', 'debit', 'dr'],
  credit: ['دائن', 'credit', 'cr'],
  party: ['الطرف', 'اسم الطرف', 'party'],
  memo: ['ملاحظة', 'ملاحظات', 'memo', 'note'],
}

function toDate(v: string) {
  const s = String(v ?? '').trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : today()
}

export function EntryImporter({ accounts, parties }: { accounts: { code: string; name: string }[]; parties: string[] }) {
  const t = useT()
  const [entries, setEntries] = useState<Entry[]>([{ key: 'm1', date: today(), description: '', lines: [blank(), blank()] }])
  const [opening, setOpening] = useState(false)
  const [results, setResults] = useState<Record<string, { ok: boolean; message: string }>>({})
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()
  const codes = useMemo(() => new Map(accounts.map((a) => [a.code, a.name])), [accounts])

  const load = async (f: File) => {
    setMsg('')
    setResults({})
    let data: string[][] = []
    try {
      if (/\.csv$/i.test(f.name)) data = (Papa.parse<string[]>(await f.text(), { skipEmptyLines: true }).data ?? []).map((r) => r.map((c) => String(c ?? '')))
      else data = (await readSheet(f)).map((r) => r.map((c) => (c == null ? '' : c instanceof Date ? c.toISOString().slice(0, 10) : String(c))))
    } catch {
      setMsg(t('مش قادر أقرا الملف. ارفع ملف Excel (.xlsx) أو CSV.'))
      return
    }
    const head = (data[0] ?? []).map((h) => h.trim().toLowerCase())
    const idx = Object.fromEntries(Object.entries(COLS).map(([k, names]) => [k, head.findIndex((h) => names.some((x) => x.toLowerCase() === h))])) as Record<string, number>
    if (idx.code < 0 || (idx.debit < 0 && idx.credit < 0)) {
      setMsg(t('الشيت لازم يبقى فيه عمود "كود الحساب" وعمودين "مدين" و"دائن".'))
      return
    }
    const get = (r: string[], k: string) => (idx[k] >= 0 ? String(r[idx[k]] ?? '').trim() : '')
    const map = new Map<string, Entry>()
    data.slice(1).forEach((r, i) => {
      if (!get(r, 'code')) return
      const key = get(r, 'entry') || (idx.entry < 0 ? 'all' : `row${i}`)
      const e = map.get(key) ?? { key, date: toDate(get(r, 'date')), description: get(r, 'description'), lines: [] }
      e.lines.push({ code: get(r, 'code'), debit: get(r, 'debit'), credit: get(r, 'credit'), party: get(r, 'party'), memo: get(r, 'memo') })
      if (!e.description && get(r, 'description')) e.description = get(r, 'description')
      map.set(key, e)
    })
    setEntries([...map.values()])
    if (!map.size) setMsg(t('مفيش سطور في الشيت'))
  }

  const template = () => {
    const csv = '﻿رقم القيد,التاريخ,البيان,كود الحساب,مدين,دائن,الطرف,ملاحظة\n1,2026-01-01,رصيد افتتاحي,1300,500000,,,\n1,2026-01-01,رصيد افتتاحي,3100,,500000,أحمد (شريك),\n'
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = 'entries-template.csv'
    a.click()
  }

  const setLine = (ei: number, li: number, k: keyof Line, v: string) =>
    setEntries((es) => es.map((e, i) => (i !== ei ? e : { ...e, lines: e.lines.map((l, j) => (j !== li ? l : { ...l, [k]: v })) })))
  const totals = (e: Entry) => ({ d: e.lines.reduce((s, l) => s + n(l.debit), 0), c: e.lines.reduce((s, l) => s + n(l.credit), 0) })
  const problems = (e: Entry) => {
    const p: string[] = []
    const { d, c } = totals(e)
    if (Math.round(d * 100) !== Math.round(c * 100)) p.push(t('مش متزن'))
    if (e.lines.some((l) => l.code && !codes.has(l.code))) p.push(t('كود حساب مش موجود'))
    if (e.lines.filter((l) => l.code).length < 2) p.push(t('محتاج سطرين على الأقل'))
    return p
  }
  const valid = entries.filter((e) => !problems(e).length && !results[e.key]?.ok)

  const post = () =>
    start(async () => {
      const payload: EntryIn[] = valid.map((e) => ({
        key: e.key,
        date: e.date,
        description: e.description || (opening ? 'رصيد افتتاحي' : 'قيد يدوي'),
        lines: e.lines.filter((l) => l.code).map((l) => ({ code: l.code, debit: n(l.debit), credit: n(l.credit), party: l.party || undefined, memo: l.memo || undefined })),
      }))
      const r = await postEntries(payload, opening)
      setResults((old) => ({ ...old, ...Object.fromEntries(r.map((x) => [x.key, x])) }))
      const ok = r.filter((x) => x.ok).length
      setMsg(`${t('اترحّل')} ${ok} ${t('من')} ${r.length}`)
    })

  const input = 'w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm'
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white p-4 text-sm">
        <label className="cursor-pointer rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700">
          {t('رفع شيت إكسيل')}
          <input type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
        </label>
        <button onClick={template} className="rounded-lg border border-gray-300 px-4 py-2 hover:bg-gray-50">
          {t('تحميل نموذج الشيت')}
        </button>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={opening} onChange={(e) => setOpening(e.target.checked)} />
          {t('دي أرصدة افتتاحية')}
        </label>
        <span className="text-gray-500">{t('الأعمدة: رقم القيد، التاريخ، البيان، كود الحساب، مدين، دائن، الطرف، ملاحظة. السطور اللي ليها نفس رقم القيد بتبقى قيد واحد.')}</span>
      </div>
      {msg && <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{msg}</div>}

      <datalist id="acc-codes">
        {accounts.map((a) => (
          <option key={a.code} value={a.code}>
            {a.name}
          </option>
        ))}
      </datalist>
      <datalist id="party-names">
        {parties.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      {entries.map((e, ei) => {
        const { d, c } = totals(e)
        const p = problems(e)
        const r = results[e.key]
        return (
          <div key={e.key} className={`rounded-xl border bg-white p-4 ${r?.ok ? 'border-green-300' : r ? 'border-red-300' : 'border-gray-200'}`}>
            <div className="mb-3 flex flex-wrap items-end gap-3">
              <label className="text-sm">
                <span className="mb-1 block text-gray-600">{t('التاريخ')}</span>
                <input type="date" value={e.date} onChange={(x) => setEntries((es) => es.map((q, i) => (i === ei ? { ...q, date: x.target.value } : q)))} className={input} />
              </label>
              <label className="min-w-64 flex-1 text-sm">
                <span className="mb-1 block text-gray-600">{t('البيان')}</span>
                <input value={e.description} onChange={(x) => setEntries((es) => es.map((q, i) => (i === ei ? { ...q, description: x.target.value } : q)))} className={input} />
              </label>
              {r && <span className={`text-sm font-semibold ${r.ok ? 'text-green-700' : 'text-red-700'}`}>{t(r.message)}</span>}
              {entries.length > 1 && !r?.ok && (
                <button onClick={() => setEntries((es) => es.filter((_, i) => i !== ei))} className="text-sm text-red-700 hover:underline">
                  {t('مسح القيد')}
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-gray-500">
                    {['كود الحساب', 'اسم الحساب', 'مدين', 'دائن', 'الطرف', 'ملاحظة'].map((h) => (
                      <th key={h} className="px-1 py-1 text-start font-medium">
                        {t(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {e.lines.map((l, li) => (
                    <tr key={li}>
                      <td className="w-28 px-1 py-1">
                        <input list="acc-codes" dir="ltr" value={l.code} onChange={(x) => setLine(ei, li, 'code', x.target.value)} className={`${input} ${l.code && !codes.has(l.code) ? 'border-red-400' : ''}`} />
                      </td>
                      <td className="min-w-40 px-1 py-1 text-gray-600">{codes.get(l.code) ?? ''}</td>
                      <td className="w-32 px-1 py-1">
                        <input inputMode="decimal" value={l.debit} onChange={(x) => setLine(ei, li, 'debit', x.target.value)} className={input} />
                      </td>
                      <td className="w-32 px-1 py-1">
                        <input inputMode="decimal" value={l.credit} onChange={(x) => setLine(ei, li, 'credit', x.target.value)} className={input} />
                      </td>
                      <td className="w-44 px-1 py-1">
                        <input list="party-names" value={l.party} onChange={(x) => setLine(ei, li, 'party', x.target.value)} className={input} />
                      </td>
                      <td className="px-1 py-1">
                        <input value={l.memo} onChange={(x) => setLine(ei, li, 'memo', x.target.value)} className={input} />
                      </td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className="px-1 py-2" colSpan={2}>
                      <button onClick={() => setEntries((es) => es.map((q, i) => (i === ei ? { ...q, lines: [...q.lines, blank()] } : q)))} className="text-xs font-normal text-brand-700 hover:underline">
                        + {t('سطر')}
                      </button>
                    </td>
                    <td className="px-2 py-2 tabular-nums">{d.toLocaleString('en-US')}</td>
                    <td className="px-2 py-2 tabular-nums">{c.toLocaleString('en-US')}</td>
                    <td className={`px-2 py-2 text-xs ${p.length ? 'text-red-700' : 'text-green-700'}`} colSpan={2}>
                      {p.length ? p.join(' · ') : t('متزن ✓')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )
      })}

      <div className="flex flex-wrap gap-3">
        <button
          onClick={() => setEntries((es) => [...es, { key: `m${Date.now()}`, date: today(), description: '', lines: [blank(), blank()] }])}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm hover:bg-gray-50"
        >
          + {t('قيد جديد')}
        </button>
        <button onClick={post} disabled={pending || !valid.length} className="rounded-lg bg-green-600 px-6 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50">
          {pending ? '…' : `${t('ترحيل القيود السليمة')} (${valid.length})`}
        </button>
      </div>
    </div>
  )
}
