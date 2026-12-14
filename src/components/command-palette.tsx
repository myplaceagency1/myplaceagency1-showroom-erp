'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { NavIcon } from './nav-icon'

type Page = { href: string; label: string; icon: string; group: string }
type Hit = { kind: 'car' | 'party' | 'lead'; href: string; title: string; sub: string }
type Labels = { placeholder: string; pages: string; car: string; party: string; lead: string; none: string; button: string; hint: string }

/** بحث سريع من أي مكان: Ctrl+K أو ⌘K أو / */
export function CommandPalette({ pages, labels }: { pages: Page[]; labels: Labels }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [loading, setLoading] = useState(false)
  const [sel, setSel] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName) || (e.target as HTMLElement)?.isContentEditable
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((o) => !o)
      } else if (e.key === '/' && !typing) {
        e.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (open) {
      setQ('')
      setHits([])
      setSel(0)
      requestAnimationFrame(() => input.current?.focus())
    }
  }, [open])

  // بحث في البيانات بعد ما يبطل كتابة بربع ثانية
  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) {
      setHits([])
      return
    }
    const ctl = new AbortController()
    const id = setTimeout(async () => {
      setLoading(true)
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal })
        const j = (await r.json()) as { results?: Hit[] }
        setHits(j.results ?? [])
      } catch {
        /* اتلغى */
      } finally {
        setLoading(false)
      }
    }, 250)
    return () => {
      clearTimeout(id)
      ctl.abort()
    }
  }, [q])

  const pageHits = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (term ? pages.filter((p) => p.label.toLowerCase().includes(term) || p.group.toLowerCase().includes(term)) : pages).slice(0, term ? 8 : 10)
  }, [q, pages])

  const items = [...pageHits.map((p) => ({ href: p.href, title: p.label, sub: p.group, icon: p.icon, tag: labels.pages })), ...hits.map((h) => ({ href: h.href, title: h.title, sub: h.sub, icon: h.kind === 'car' ? 'car' : h.kind === 'lead' ? 'lead' : 'contacts', tag: labels[h.kind] }))]

  const go = (href: string) => {
    setOpen(false)
    router.push(href)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm text-gray-500 hover:bg-gray-100 sm:w-64"
        aria-label={labels.button}
      >
        <NavIcon name="search" className="h-4 w-4" />
        <span className="hidden sm:inline">{labels.button}</span>
        <kbd className="ms-auto hidden rounded border border-gray-200 bg-white px-1.5 text-[10px] font-semibold text-gray-500 sm:inline" dir="ltr">
          Ctrl K
        </kbd>
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/40 p-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-gray-100 px-4">
              <NavIcon name="search" className="h-5 w-5 text-gray-400" />
              <input
                ref={input}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setSel(0)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setOpen(false)
                  else if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setSel((s) => Math.min(s + 1, items.length - 1))
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setSel((s) => Math.max(s - 1, 0))
                  } else if (e.key === 'Enter' && items[sel]) go(items[sel].href)
                }}
                placeholder={labels.placeholder}
                className="h-14 w-full bg-transparent text-base outline-none"
              />
              {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-transparent" />}
            </div>
            <ul className="max-h-[55vh] overflow-y-auto p-2">
              {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-gray-500">{labels.none}</li>}
              {items.map((it, i) => (
                <li key={it.href + i}>
                  <button
                    type="button"
                    onMouseEnter={() => setSel(i)}
                    onClick={() => go(it.href)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start ${i === sel ? 'bg-gray-100' : ''}`}
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gray-100 text-gray-600">
                      <NavIcon name={it.icon} className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{it.title}</span>
                      {it.sub && <span className="block truncate text-xs text-gray-500">{it.sub}</span>}
                    </span>
                    <span className="text-[11px] text-gray-400">{it.tag}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="border-t border-gray-100 px-4 py-2 text-[11px] text-gray-400">{labels.hint}</div>
          </div>
        </div>
      )}
    </>
  )
}
