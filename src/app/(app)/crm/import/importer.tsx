'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import Papa from 'papaparse'
import { readSheet } from 'read-excel-file/browser'
import { useT } from '@/components/i18n-client'
import { classifyLeads, importLeads, type Verdict } from '@/lib/ai/leads-filter'

const EXAMPLE = 'مناسب لو: الميزانية 700 ألف أو أكتر، ومن إسكندرية أو البحيرة، وعايز عربية مستعملة موديل 2018 أو أحدث.\nمش مناسب لو: بيسأل على تقسيط من غير مقدم، أو رقمه ناقص.'
const tone = { qualified: 'bg-green-50 text-green-700', review: 'bg-amber-50 text-amber-800', rejected: 'bg-red-50 text-red-700' }
const label = { qualified: 'مناسب', review: 'محتاج مراجعة', rejected: 'مش مناسب' }

export function LeadImporter({
  enabled,
  staff,
  me,
  defaultFollowUp,
}: {
  enabled: boolean
  staff: { id: string; name: string }[]
  me: string
  defaultFollowUp: string
}) {
  const t = useT()
  const [fileName, setFileName] = useState('')
  const [header, setHeader] = useState<string[]>([])
  const [rows, setRows] = useState<string[][]>([])
  const [criteria, setCriteria] = useState('')
  const [verdicts, setVerdicts] = useState<Verdict[]>([])
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [filter, setFilter] = useState<'all' | Verdict['decision']>('all')
  const [source, setSource] = useState('facebook')
  const [assignees, setAssignees] = useState<string[]>([me])
  const [followUp, setFollowUp] = useState(defaultFollowUp)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()

  const load = async (f: File) => {
    setMsg(null)
    setVerdicts([])
    setFileName(f.name)
    let data: string[][] = []
    try {
      if (/\.csv$/i.test(f.name)) {
        const text = await f.text()
        data = (Papa.parse<string[]>(text, { skipEmptyLines: true }).data ?? []).map((r) => r.map((c) => String(c ?? '')))
      } else {
        const sheet = await readSheet(f)
        data = sheet.map((r) => r.map((c) => (c == null ? '' : c instanceof Date ? c.toISOString().slice(0, 10) : String(c))))
      }
    } catch {
      setMsg({ ok: false, text: t('مش قادر أقرا الملف. ارفع ملف Excel (.xlsx) أو CSV.') })
      return
    }
    data = data.filter((r) => r.some((c) => c.trim()))
    setHeader(data[0] ?? [])
    setRows(data.slice(1, 501))
  }

  const counts = useMemo(() => {
    const c = { qualified: 0, review: 0, rejected: 0 }
    for (const v of verdicts) c[v.decision]++
    return c
  }, [verdicts])
  const shown = verdicts.filter((v) => filter === 'all' || v.decision === filter)

  const classify = () =>
    start(async () => {
      setMsg(null)
      const r = await classifyLeads(header, rows, criteria)
      if (r.error) return setMsg({ ok: false, text: t(r.error === 'not_configured' ? 'الذكاء الاصطناعي لسه مش متفعل' : r.error) })
      setVerdicts(r.verdicts!)
      setPicked(new Set(r.verdicts!.filter((v) => v.decision === 'qualified').map((v) => v.row)))
    })

  const doImport = () =>
    start(async () => {
      const items = verdicts.filter((v) => picked.has(v.row))
      const r = await importLeads(items, { source, assignees, followUp: followUp || null })
      if (r.error) return setMsg({ ok: false, text: t(r.error) })
      setMsg({ ok: true, text: `${t('اتضاف')} ${r.created} ${t('عميل محتمل')}${r.skipped ? ` · ${t('اتساب')} ${r.skipped} ${t('(مكرر أو من غير اسم)')}` : ''}` })
      setVerdicts([])
    })

  const box = 'rounded-2xl border border-gray-200 bg-white p-5'
  const input = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-600'

  return (
    <div className="space-y-6">
      {!enabled && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          {t('الذكاء الاصطناعي لسه مش متفعل. مدير النظام محتاج يضيف مفتاح ANTHROPIC_API_KEY في إعدادات الاستضافة.')}
        </div>
      )}
      {msg && (
        <div className={`rounded-xl px-5 py-3 text-sm ${msg.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
          {msg.text}{' '}
          {msg.ok && (
            <Link href="/crm" className="font-semibold underline">
              {t('افتح إدارة العملاء')}
            </Link>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className={box}>
          <h2 className="mb-1 font-semibold">{t('١. ارفع الشيت')}</h2>
          <p className="mb-3 text-sm text-gray-500">{t('Excel أو CSV من فورم الإعلان أو جوجل شيت. أول صف لازم يكون أسماء الأعمدة. لحد 500 صف.')}</p>
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-600 hover:border-brand-600">
            <input type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
            <span className="font-semibold text-brand-700">{t('اختار ملف')}</span>
            <span className="mt-1">{fileName || t('xlsx أو csv')}</span>
          </label>
          {rows.length > 0 && (
            <p className="mt-3 text-sm text-gray-600">
              {rows.length} {t('صف')} · {t('الأعمدة')}: <span dir="auto">{header.filter(Boolean).join('، ')}</span>
            </p>
          )}
        </div>
        <div className={box}>
          <h2 className="mb-1 font-semibold">{t('٢. اكتب شروطك')}</h2>
          <p className="mb-3 text-sm text-gray-500">{t('بالكلام العادي: الميزانية، المنطقة، نوع العربية، الموديل، طريقة الدفع…')}</p>
          <textarea value={criteria} onChange={(e) => setCriteria(e.target.value)} rows={5} placeholder={t(EXAMPLE)} className={input} />
          <button
            onClick={classify}
            disabled={!enabled || pending || !rows.length || !criteria.trim()}
            className="mt-3 w-full rounded-xl bg-brand-600 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {pending && !verdicts.length ? t('بيفلتر… ممكن ياخد دقيقة') : t('فلتر الليدز بالذكاء الاصطناعي')}
          </button>
        </div>
      </div>

      {verdicts.length > 0 && (
        <div className={box}>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h2 className="me-auto font-semibold">{t('٣. راجع النتيجة')}</h2>
            {(['all', 'qualified', 'review', 'rejected'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setFilter(k)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${filter === k ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900' : 'bg-gray-100 text-gray-600'}`}
              >
                {k === 'all' ? `${t('الكل')} ${verdicts.length}` : `${t(label[k])} ${counts[k]}`}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500">
                  <th className="px-2 py-2">
                    <input
                      type="checkbox"
                      checked={shown.length > 0 && shown.every((v) => picked.has(v.row))}
                      onChange={(e) =>
                        setPicked((p) => {
                          const n = new Set(p)
                          shown.forEach((v) => (e.target.checked ? n.add(v.row) : n.delete(v.row)))
                          return n
                        })
                      }
                    />
                  </th>
                  {['النتيجة', 'الاسم', 'التليفون', 'عايز إيه', 'الميزانية', 'المدينة', 'السبب'].map((h) => (
                    <th key={h} className="px-3 py-2 text-start font-medium">
                      {t(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {shown.map((v) => (
                  <tr key={v.row} className={picked.has(v.row) ? 'bg-brand-50/40' : ''}>
                    <td className="px-2 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={picked.has(v.row)}
                        onChange={(e) =>
                          setPicked((p) => {
                            const n = new Set(p)
                            if (e.target.checked) n.add(v.row)
                            else n.delete(v.row)
                            return n
                          })
                        }
                      />
                    </td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone[v.decision]}`}>{t(label[v.decision])}</span>
                    </td>
                    <td className="px-3 py-2 font-medium">{v.name}</td>
                    <td className="px-3 py-2" dir="ltr">
                      {v.phone}
                    </td>
                    <td className="max-w-48 truncate px-3 py-2" title={v.interest}>
                      {v.interest}
                    </td>
                    <td className="px-3 py-2 tabular-nums">{v.budget ? v.budget.toLocaleString('en-US') : '—'}</td>
                    <td className="px-3 py-2">{v.city || '—'}</td>
                    <td className="min-w-56 px-3 py-2 text-gray-600">{v.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6 grid gap-4 border-t border-gray-100 pt-5 md:grid-cols-4">
            <label className="text-sm">
              <span className="mb-1 block text-gray-600">{t('المصدر')}</span>
              <select value={source} onChange={(e) => setSource(e.target.value)} className={input}>
                {[
                  ['facebook', 'فيسبوك'],
                  ['instagram', 'إنستجرام'],
                  ['website', 'الموقع'],
                  ['whatsapp', 'واتساب'],
                  ['other', 'أخرى'],
                ].map(([k, l]) => (
                  <option key={k} value={k}>
                    {t(l)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-gray-600">{t('أول متابعة')}</span>
              <input type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} className={input} />
            </label>
            <div className="text-sm md:col-span-2">
              <span className="mb-1 block text-gray-600">{t('وزّع على')}</span>
              <div className="flex flex-wrap gap-2">
                {(staff.length ? staff : [{ id: me, name: t('أنا') }]).map((s) => (
                  <label key={s.id} className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5">
                    <input
                      type="checkbox"
                      checked={assignees.includes(s.id)}
                      onChange={(e) => setAssignees((a) => (e.target.checked ? [...a, s.id] : a.filter((x) => x !== s.id)))}
                    />
                    {s.name}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <button
            onClick={doImport}
            disabled={pending || !picked.size}
            className="mt-5 rounded-xl bg-green-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
          >
            {pending ? '…' : `${t('دخّل المختارين إدارة العملاء')} (${picked.size})`}
          </button>
        </div>
      )}
    </div>
  )
}
