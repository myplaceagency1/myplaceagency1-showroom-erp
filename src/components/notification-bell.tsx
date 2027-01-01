'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { NavIcon } from './nav-icon'

type Item = { id: string; kind: string; tone: 'red' | 'amber' | 'blue'; title: string; sub?: string; href: string; at: string }
type Labels = { title: string; empty: string; markAll: string; button: string }

const KEY = 'seen-notices'
const readSeen = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}

const dot = { red: 'bg-red-500', amber: 'bg-amber-500', blue: 'bg-sky-500' }
const icon: Record<string, string> = {
  approval: 'check',
  cheque_overdue: 'alert',
  cheque_due: 'alert',
  reservation: 'car',
  import: 'car',
  crm: 'lead',
  appointment: 'calendar',
}

/** جرس التنبيهات: بيتحدث كل دقيقتين وكل ما الصفحة تتغير */
export function NotificationBell({ labels }: { labels: Labels }) {
  const [items, setItems] = useState<Item[]>([])
  const [seen, setSeen] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const path = usePathname()

  const last = useRef(0)

  // التنبيهات بتجمع من 13 استعلام: مرة كل نص دقيقة بالكتير مع التنقل، ومن غير طلبات والتاب في الخلفية
  const load = useCallback(async () => {
    if (document.hidden || Date.now() - last.current < 30_000) return
    last.current = Date.now()
    try {
      const r = await fetch('/api/notifications', { cache: 'no-store' })
      if (r.ok) setItems(((await r.json()) as { items: Item[] }).items)
    } catch {
      /* الشبكة واقعة؛ نجرب تاني بعدين */
    }
  }, [])

  useEffect(() => {
    setSeen(readSeen())
    load()
    const id = setInterval(load, 120_000)
    document.addEventListener('visibilitychange', load)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', load)
    }
  }, [load])

  useEffect(() => {
    setOpen(false)
    load()
  }, [path, load])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const unread = items.filter((i) => !seen.includes(i.id)).length
  const markAll = () => {
    // نحتفظ بس بالحاجات اللي لسه موجودة علشان التخزين مايكبرش
    const ids = items.map((i) => i.id)
    setSeen(ids)
    try {
      localStorage.setItem(KEY, JSON.stringify(ids))
    } catch {
      /* التخزين مقفول */
    }
  }

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={labels.button}
        aria-expanded={open}
        className="relative grid h-10 w-10 place-items-center rounded-xl text-gray-600 hover:bg-gray-100"
      >
        <NavIcon name="bell" />
        {unread > 0 && (
          <span className="absolute top-1 end-1 grid h-4 min-w-4 place-items-center rounded-full bg-ignite-500 px-1 text-[10px] font-bold text-white tabular-nums">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute end-0 top-12 z-50 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <span className="font-bold">{labels.title}</span>
            {unread > 0 && (
              <button type="button" onClick={markAll} className="text-xs font-semibold text-brand-700 hover:underline">
                {labels.markAll}
              </button>
            )}
          </div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-10 text-center text-sm text-gray-500">{labels.empty}</li>}
            {items.map((n) => {
              const isNew = !seen.includes(n.id)
              return (
                <li key={n.id} className="border-b border-gray-50 last:border-0">
                  <Link href={n.href} className={`flex gap-3 px-4 py-3 hover:bg-gray-50 ${isNew ? '' : 'opacity-70'}`}>
                    <span className="relative mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gray-100 text-gray-600">
                      <NavIcon name={icon[n.kind] ?? 'bell'} className="h-4 w-4" />
                      <span className={`absolute -top-0.5 -end-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${dot[n.tone]}`} />
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-sm ${isNew ? 'font-semibold' : ''}`}>{n.title}</span>
                      {n.sub && <span className="block truncate text-xs text-gray-500">{n.sub}</span>}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
