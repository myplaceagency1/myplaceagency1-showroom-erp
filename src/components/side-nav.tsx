'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { NavIcon } from './nav-icon'
import { useT } from './i18n-client'
import { matchPath, type NavPage } from '@/lib/nav-families'

export type NavEntry = { id: string; label: string; icon: string; pages: NavPage[]; badge?: number }

const KEY = 'nav:pins'
const EVENT = 'nav-pins'

function usePins() {
  const [pins, setPins] = useState<string[]>([])
  useEffect(() => {
    const read = () => {
      try {
        const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
        setPins(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])
      } catch {
        setPins([])
      }
    }
    read()
    window.addEventListener(EVENT, read)
    return () => window.removeEventListener(EVENT, read)
  }, [])
  const toggle = (href: string) => {
    const next = pins.includes(href) ? pins.filter((p) => p !== href) : [...pins, href].slice(-6)
    setPins(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
      window.dispatchEvent(new Event(EVENT))
    } catch {
      /* التخزين مقفول */
    }
  }
  return { pins, toggle }
}

const closeDrawer = () => {
  const box = document.getElementById('nav-toggle') as HTMLInputElement | null
  if (box) box.checked = false
}

function Item({ href, icon, label, active, badge }: { href: string; icon: string; label: string; active: boolean; badge?: number }) {
  return (
    <Link href={href} onClick={closeDrawer} aria-current={active ? 'page' : undefined} className={`relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
      {active && <span className="absolute inset-y-2 start-0 w-1 rounded-full bg-ignite-500" />}
      <NavIcon name={icon} className={`h-5 w-5 shrink-0 ${active ? 'text-ignite-400' : 'text-slate-500'}`} />
      <span className="flex-1 truncate">{label}</span>
      {!!badge && <span className="rounded-full bg-ignite-500 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">{badge}</span>}
    </Link>
  )
}

export function SideNav({ entries }: { entries: NavEntry[] }) {
  const t = useT()
  const path = usePathname()
  const { pins } = usePins()
  const all = entries.flatMap((e) => e.pages)
  const current = matchPath(path, all.map((p) => p.href))
  const pinned = pins.map((h) => all.find((p) => p.href === h)).filter((p): p is NavPage => !!p)
  return (
    <nav className="flex-1 space-y-0.5">
      {pinned.length > 0 && (
        <div className="mb-3 border-b border-white/5 pb-3">
          <div className="mb-1 px-3 text-[11px] font-semibold text-slate-500">{t('المثبتة')}</div>
          {pinned.map((p) => (
            <Item key={p.href} href={p.href} icon={p.icon} label={p.label} active={current === p.href} />
          ))}
        </div>
      )}
      {entries.map((e) => (
        <Item key={e.id} href={e.pages[0].href} icon={e.icon} label={e.label} badge={e.badge} active={e.pages.some((p) => p.href === current)} />
      ))}
    </nav>
  )
}

/** تبويبات صفحات نفس القسم + تثبيت الصفحة الحالية */
export function SectionTabs({ entries }: { entries: NavEntry[] }) {
  const t = useT()
  const path = usePathname()
  const { pins, toggle } = usePins()
  const current = matchPath(path, entries.flatMap((e) => e.pages.map((p) => p.href)))
  const entry = entries.find((e) => e.pages.some((p) => p.href === current))
  if (!entry || entry.pages.length < 2 || !current) return null
  const pinned = pins.includes(current)
  return (
    <div className="mb-6 flex items-center gap-2 rounded-xl border border-gray-200 bg-white p-1 text-sm print:hidden">
      <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
        {entry.pages.map((p) => (
          <Link key={p.href} href={p.href} aria-current={current === p.href ? 'page' : undefined} className={`flex min-h-10 items-center whitespace-nowrap rounded-lg px-4 font-medium ${current === p.href ? 'bg-brand-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            {p.label}
          </Link>
        ))}
      </div>
      <button type="button" onClick={() => toggle(current)} aria-pressed={pinned} className="min-h-10 shrink-0 rounded-lg px-3 text-gray-500 hover:bg-gray-100" title={t(pinned ? 'شيل التثبيت' : 'ثبّت الصفحة في القايمة')} aria-label={t(pinned ? 'شيل التثبيت' : 'ثبّت الصفحة في القايمة')}>
        {pinned ? '★' : '☆'}
      </button>
    </div>
  )
}

/** شريط الموبايل: أول أربع أقسام للمستخدم + زرار القايمة */
export function BottomBar({ entries }: { entries: NavEntry[] }) {
  const t = useT()
  const path = usePathname()
  const current = matchPath(path, entries.flatMap((e) => e.pages.map((p) => p.href)))
  const order = ['home', 'cars', 'sales', 'crm', 'money', 'approve', 'accounting', 'staff']
  const top = order.map((id) => entries.find((e) => e.id === id)).filter((e): e is NavEntry => !!e).slice(0, 4)
  return (
    <nav aria-label={t('التنقل السريع')} className="fixed inset-x-0 bottom-0 z-30 flex border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden">
      {top.map((e) => {
        const active = e.pages.some((p) => p.href === current)
        return (
          <Link key={e.id} href={e.pages[0].href} aria-current={active ? 'page' : undefined} className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium ${active ? 'text-brand-700' : 'text-gray-500'}`}>
            <NavIcon name={e.icon} className="h-5 w-5" />
            <span className="max-w-full truncate">{e.label}</span>
          </Link>
        )
      })}
      <label htmlFor="nav-toggle" className="flex min-h-14 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-gray-500">
        <NavIcon name="menu" className="h-5 w-5" />
        {t('القايمة')}
      </label>
    </nav>
  )
}
