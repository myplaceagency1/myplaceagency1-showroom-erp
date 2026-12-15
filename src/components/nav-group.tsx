'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

/**
 * مجموعة في القايمة الجانبية بتتقفل وتتفتح بالضغط على عنوانها.
 * المجموعة اللي فيها الصفحة الحالية بتفضل مفتوحة، والباقي بيفتكر آخر حالة.
 */
export function NavGroup({ id, title, hrefs, children }: { id: string; title: string; hrefs: string[]; children: React.ReactNode }) {
  const path = usePathname()
  const here = hrefs.some((h) => path === h || path.startsWith(h + '/'))
  const [open, setOpen] = useState(true)

  useEffect(() => {
    try {
      const v = localStorage.getItem(`nav:${id}`)
      setOpen(here || v !== '0')
    } catch {
      setOpen(true)
    }
  }, [id, here])

  const toggle = () => {
    const next = !open
    setOpen(next)
    try {
      localStorage.setItem(`nav:${id}`, next ? '1' : '0')
    } catch {
      /* التخزين مقفول */
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="mb-1 flex w-full items-center justify-between rounded-lg px-3 py-1 text-[11px] font-semibold tracking-wide text-slate-500 hover:text-slate-300"
      >
        {title}
        <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 transition-transform ${open ? '' : '-rotate-90 rtl:rotate-90'}`} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className={`space-y-0.5 ${open ? '' : 'hidden'}`}>{children}</div>
    </div>
  )
}
