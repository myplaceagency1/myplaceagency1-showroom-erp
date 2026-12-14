'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useT } from './i18n-client'
import { NavIcon } from './nav-icon'
import { confirmProposal } from '@/lib/ai/confirm'
import type { Proposal } from '@/lib/ai/assistant'

type Msg = { role: 'user' | 'assistant'; content: string; proposals?: Proposal[] }
type Done = Record<string, { ok: boolean; message: string; href?: string }>

const SUGGEST = ['كام عربية متاحة دلوقتي؟', 'مين متابعاته متأخرة؟', 'مواعيد النهارده إيه؟', 'مين عليه فلوس لينا؟']

function ProposalCard({ p, id, done, onDone }: { p: Proposal; id: string; done?: Done[string]; onDone: (r: Done[string]) => void }) {
  const t = useT()
  const [pending, start] = useTransition()
  const title =
    p.kind === 'create_lead' ? t('إضافة عميل محتمل') : p.kind === 'create_appointment' ? t('حجز ميعاد') : t('إضافة ملاحظة على العميل')
  const rows: [string, string | number | undefined][] =
    p.kind === 'create_lead'
      ? [
          [t('الاسم'), p.data.name],
          [t('التليفون'), p.data.phone],
          [t('عايز إيه'), p.data.interest],
          [t('الميزانية'), p.data.budget?.toLocaleString('en-US')],
          [t('المتابعة الجاية'), p.data.next_follow_up],
        ]
      : p.kind === 'create_appointment'
        ? [
            [t('العنوان'), p.data.title],
            [t('اليوم'), p.data.date],
            [t('الساعة'), p.data.time],
            [t('المدة'), p.data.minutes ? `${p.data.minutes} ${t('دقيقة')}` : undefined],
          ]
        : [[t('الملاحظة'), p.data.note]]
  return (
    <div className="mt-2 rounded-xl border border-brand-600/30 bg-brand-50 p-3 text-sm">
      <div className="mb-1.5 font-semibold text-brand-700">{title}</div>
      <dl className="space-y-0.5">
        {rows
          .filter(([, v]) => v !== undefined && v !== '')
          .map(([k, v]) => (
            <div key={k} className="flex gap-2">
              <dt className="text-gray-500">{k}:</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
      </dl>
      {done ? (
        <div className={`mt-2 text-xs font-semibold ${done.ok ? 'text-green-700' : 'text-red-700'}`}>
          {t(done.message)}{' '}
          {done.href && (
            <Link href={done.href} className="underline">
              {t('فتح')}
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-2 flex gap-2">
          <button
            disabled={pending}
            onClick={() => start(async () => onDone(await confirmProposal(p)))}
            className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {pending ? '…' : t('تأكيد')}
          </button>
          <button onClick={() => onDone({ ok: false, message: 'اتلغى' })} className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs">
            {t('إلغاء')}
          </button>
        </div>
      )}
      <span className="hidden">{id}</span>
    </div>
  )
}

export function Assistant({ enabled }: { enabled: boolean }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Done>({})
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('assistant')
      if (saved) setMsgs(JSON.parse(saved))
    } catch {}
  }, [])
  useEffect(() => {
    try {
      sessionStorage.setItem('assistant', JSON.stringify(msgs.slice(-30)))
    } catch {}
    end.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs, busy])

  const send = async (text: string) => {
    const q = text.trim()
    if (!q || busy) return
    const next: Msg[] = [...msgs, { role: 'user', content: q }]
    setMsgs(next)
    setInput('')
    setBusy(true)
    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })) }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setMsgs([...next, { role: 'assistant', content: data.text || '✓', proposals: data.proposals }])
    } catch {
      setMsgs([...next, { role: 'assistant', content: t('حصلت مشكلة في الاتصال بالمساعد، جرّب تاني.') }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-5 end-5 z-40 flex items-center gap-2 rounded-full bg-gradient-to-br from-brand-600 to-indigo-700 px-4 py-3 text-sm font-semibold text-white shadow-xl shadow-brand-600/30 transition hover:scale-105 print:hidden"
        aria-expanded={open}
      >
        <NavIcon name="spark" className="h-5 w-5" />
        <span className="hidden sm:inline">{t('المساعد الذكي')}</span>
      </button>

      {open && (
        <div className="fixed inset-x-3 bottom-20 z-50 flex max-h-[75vh] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl sm:inset-x-auto sm:end-5 sm:w-[26rem] print:hidden">
          <div className="flex items-center justify-between border-b border-gray-100 bg-gradient-to-l from-brand-600 to-indigo-700 px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <NavIcon name="spark" className="h-5 w-5" />
              <div>
                <div className="text-sm font-bold">{t('المساعد الذكي')}</div>
                <div className="text-[11px] opacity-80">{t('بيشوف بس اللي صلاحياتك تسمح بيه')}</div>
              </div>
            </div>
            <div className="flex gap-1">
              {msgs.length > 0 && (
                <button onClick={() => setMsgs([])} className="rounded-lg px-2 py-1 text-xs hover:bg-white/15">
                  {t('محادثة جديدة')}
                </button>
              )}
              <button onClick={() => setOpen(false)} className="rounded-lg px-2 py-1 hover:bg-white/15" aria-label={t('إغلاق')}>
                <NavIcon name="close" className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            {!enabled ? (
              <div className="rounded-xl bg-amber-50 p-4 text-amber-900">
                <div className="font-semibold">{t('المساعد لسه مش متفعل')}</div>
                <p className="mt-1">{t('مدير النظام محتاج يضيف مفتاح ANTHROPIC_API_KEY في إعدادات الاستضافة.')}</p>
              </div>
            ) : (
              <>
                {!msgs.length && (
                  <div>
                    <p className="text-gray-600">{t('اسألني عن العربيات أو العملاء أو المواعيد أو الحسابات، أو قولي أسجلك حاجة.')}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {SUGGEST.map((s) => (
                        <button key={s} onClick={() => send(t(s))} className="rounded-full border border-gray-200 px-3 py-1.5 text-xs hover:border-brand-600 hover:text-brand-700">
                          {t(s)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {msgs.map((m, i) => (
                  <div key={i} className={m.role === 'user' ? 'flex justify-end' : ''}>
                    <div
                      className={`max-w-[90%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                        m.role === 'user' ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-900'
                      }`}
                    >
                      {m.content}
                    </div>
                    {m.proposals?.map((p, j) => {
                      const id = `${i}-${j}`
                      return <ProposalCard key={id} id={id} p={p} done={done[id]} onDone={(r) => setDone((d) => ({ ...d, [id]: r }))} />
                    })}
                  </div>
                ))}
                {busy && <div className="w-16 animate-pulse rounded-2xl bg-gray-100 px-3.5 py-2.5 text-gray-500">…</div>}
                <div ref={end} />
              </>
            )}
          </div>

          {enabled && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                send(input)
              }}
              className="flex gap-2 border-t border-gray-100 p-3"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t('اكتب سؤالك…')}
                className="flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-600"
              />
              <button disabled={busy || !input.trim()} className="rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white disabled:opacity-50">
                {t('إرسال')}
              </button>
            </form>
          )}
        </div>
      )}
    </>
  )
}
