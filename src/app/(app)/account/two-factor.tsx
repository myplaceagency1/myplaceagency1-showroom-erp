'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { inputCls } from '@/components/ui'
import { startMfa, confirmMfa, cancelMfa, turnOffMfa } from './mfa-actions'

type Txt = Record<string, string>

export function TwoFactor({ on, txt }: { on: boolean; txt: Txt }) {
  const router = useRouter()
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<{ bad?: boolean; text: string } | null>(null)
  const [busy, start] = useTransition()
  const btn = 'rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50'

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{txt.about}</p>
      <p className="text-sm"><b>{txt.status}:</b> {on ? txt.on : txt.off}</p>
      {!on && !setup && (
        <button className={btn + ' bg-brand-700 text-white'} disabled={busy} onClick={() => start(async () => {
          setMsg(null)
          const r = await startMfa()
          if (r.error || !r.id) setMsg({ bad: true, text: r.error ?? '' })
          else setSetup({ id: r.id, qr: r.qr!, secret: r.secret! })
        })}>{txt.turnOn}</button>
      )}
      {setup && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); start(async () => {
          const r = await confirmMfa(setup.id, code)
          if (r.error) { setMsg({ bad: true, text: r.error }); setCode(''); return }
          setSetup(null); setCode(''); setMsg({ text: txt.done }); router.refresh()
        }) }}>
          <ol className="list-decimal space-y-1 ps-5 text-sm text-gray-600">
            <li>{txt.step1}</li><li>{txt.step2}</li><li>{txt.step3}</li>
          </ol>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.qr} alt={txt.qrAlt} width={180} height={180} className="rounded-xl bg-white p-2" />
          <p className="text-xs text-gray-500">{txt.manual} <code dir="ltr" className="break-all">{setup.secret}</code></p>
          <div className="flex flex-wrap items-center gap-2">
            <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={7} required placeholder="123456" dir="ltr" aria-label={txt.code} className={inputCls + ' w-36 text-center tracking-[0.3em] tabular-nums'} />
            <button className={btn + ' bg-brand-700 text-white'} disabled={busy}>{txt.confirm}</button>
            <button type="button" className={btn + ' border border-gray-300'} onClick={() => { cancelMfa(setup.id); setSetup(null) }}>{txt.cancel}</button>
          </div>
        </form>
      )}
      {on && (
        <button className={btn + ' border border-red-300 text-red-700'} disabled={busy} onClick={() => {
          if (!window.confirm(txt.sureOff)) return
          start(async () => { const r = await turnOffMfa(); setMsg(r.error ? { bad: true, text: r.error } : { text: txt.offDone }); router.refresh() })
        }}>{txt.turnOff}</button>
      )}
      {msg && <p role="alert" className={'text-sm ' + (msg.bad ? 'text-red-700' : 'text-emerald-700')}>{msg.text}</p>}
    </div>
  )
}
