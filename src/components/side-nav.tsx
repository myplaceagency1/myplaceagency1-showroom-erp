'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { NavIcon } from './nav-icon'
import { useT } from './i18n-client'
import { matchPath, type NavEntry, type NavGroup, type NavPage } from '@/lib/nav-families'

const KEY = 'nav:pins'
const CLOSED = 'nav:closed'
const EVENT = 'nav-pins'

const readList = (key: string): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
const writeList = (key: string, v: string[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {
    /* التخزين مقفول */
  }
}

function usePins() {
  const [pins, setPins] = useState<string[]>([])
  useEffect(() => {
    const read = () => setPins(readList(KEY))
    read()
    window.addEventListener(EVENT, read)
    return () => window.removeEventListener(EVENT, read)
  }, [])
  const toggle = (href: string) => {
    const next = pins.includes(href) ? pins.filter((p) => p !== href) : [...pins, href].slice(-6)
    setPins(next)
    writeList(KEY, next)
    window.dispatchEvent(new Event(EVENT))
  }
  return { pins, toggle }
}

const pagesOf = (groups: NavGroup[]) => groups.flatMap((g) => g.entries.flatMap((e) => e.pages))

function useHere(groups: NavGroup[]) {
  const path = usePathname()
  const all = pagesOf(groups)
  const current = matchPath(path, all.map((p) => p.href))
  const entry = groups.flatMap((g) => g.entries).find((e) => e.pages.some((p) => p.href === current))
  const group = groups.find((g) => entry && g.entries.includes(entry))
  return { path, all, current, entry, group }
}

function Item({ href, icon, label, active, badge }: { href: string; icon: string; label: string; active: boolean; badge?: number }) {
  return (
    <Link href={href} aria-current={active ? 'page' : undefined} className={`relative flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${active ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
      {active && <span className="absolute inset-y-2 start-0 w-1 rounded-full bg-ignite-500" />}
      <NavIcon name={icon} className={`h-5 w-5 shrink-0 ${active ? 'text-ignite-400' : 'text-slate-500'}`} />
      <span className="flex-1 truncate">{label}</span>
      {!!badge && <span className="rounded-full bg-ignite-500 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">{badge}</span>}
    </Link>
  )
}

/** قايمة الكمبيوتر: مجموعات بتتفتح وتتقفل، والمجموعة اللي أنت فيها بتفضل مفتوحة */
export function SideNav({ groups }: { groups: NavGroup[] }) {
  const t = useT()
  const { all, current, group } = useHere(groups)
  const { pins } = usePins()
  const [closed, setClosed] = useState<string[]>([])
  const box = useRef<HTMLElement>(null)
  useEffect(() => setClosed(readList(CLOSED)), [])
  useEffect(() => {
    // بين أقواس: scrollIntoView بيرجّع قيمة في المتصفحات الجديدة وReact هيعتبرها دالة تنضيف
    box.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [current])
  const flip = (id: string) =>
    setClosed((c) => {
      const next = c.includes(id) ? c.filter((x) => x !== id) : [...c, id]
      writeList(CLOSED, next)
      return next
    })
  const pinned = pins.map((h) => all.find((p) => p.href === h)).filter((p): p is NavPage => !!p)
  return (
    <nav ref={box} className="flex-1" aria-label={t('القايمة')}>
      {pinned.length > 0 && (
        <div className="mb-3 border-b border-white/5 pb-3">
          <div className="mb-1 px-3 text-xs font-semibold text-ignite-400">{t('المثبتة')}</div>
          {pinned.map((p) => (
            <Item key={p.href} href={p.href} icon={p.icon} label={p.label} active={current === p.href} />
          ))}
        </div>
      )}
      {groups.map((g) => {
        const shut = closed.includes(g.id) && g.id !== group?.id
        return (
          <div key={g.id} className="mb-2">
            <button type="button" aria-expanded={!shut} onClick={() => flip(g.id)} className="flex min-h-8 w-full items-center justify-between rounded-lg px-3 text-xs font-semibold text-slate-500 hover:text-slate-200">
              <span>{g.label}</span>
              <span aria-hidden>{shut ? '+' : '−'}</span>
            </button>
            {!shut && g.entries.map((e) => <Item key={e.id} href={e.pages[0].href} icon={e.icon} label={e.label} badge={e.badge} active={e.pages.some((p) => p.href === current)} />)}
          </div>
        )
      })}
    </nav>
  )
}

/** عنوان الموبايل في الشريط العلوي: المجموعة وتحتها القسم */
export function MobileTitle({ groups, fallback }: { groups: NavGroup[]; fallback: string }) {
  const t = useT()
  const { current, entry, group } = useHere(groups)
  const { pins, toggle } = usePins()
  const pinned = !!current && pins.includes(current)
  return (
    <div className="flex min-w-0 items-center gap-1 lg:hidden">
      <div className="min-w-0">
        <div className="truncate text-xs text-gray-500">{group?.label ?? fallback}</div>
        <div className="truncate font-bold leading-tight">{entry?.label ?? fallback}</div>
      </div>
      {current && (
        <button type="button" onClick={() => toggle(current)} aria-pressed={pinned} aria-label={t(pinned ? 'شيل التثبيت' : 'ثبّت الصفحة في القايمة')} className={`grid h-10 w-10 shrink-0 place-items-center text-lg ${pinned ? 'text-brand-700' : 'text-gray-400'}`}>
          <span aria-hidden>{pinned ? '★' : '☆'}</span>
        </button>
      )}
    </div>
  )
}

/** تبويبات صفحات نفس القسم + تثبيت الصفحة الحالية */
export function SectionTabs({ groups }: { groups: NavGroup[] }) {
  const t = useT()
  const { pins, toggle } = usePins()
  const { current, entry } = useHere(groups)
  const row = useRef<HTMLDivElement>(null)
  // على الموبايل التبويب المفتوح ممكن يبقى برّه الشاشة
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>('[aria-current]')
    const box = row.current
    if (el && box) {
      const a = el.getBoundingClientRect()
      const b = box.getBoundingClientRect()
      box.scrollBy({ left: a.left + a.width / 2 - (b.left + b.width / 2) })
    }
  }, [current])
  if (!entry || !current) return null
  const pinned = pins.includes(current)
  return (
    <div className={`mb-5 items-center gap-2 text-sm print:hidden ${entry.pages.length > 1 ? 'flex' : 'hidden lg:flex'}`}>
      <div ref={row} className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none]">
        {entry.pages.length > 1 &&
          entry.pages.map((p) => (
            <Link key={p.href} href={p.href} aria-current={current === p.href ? 'page' : undefined} className={`flex min-h-10 items-center whitespace-nowrap rounded-xl border px-4 font-medium ${current === p.href ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-100'}`}>
              {p.label}
            </Link>
          ))}
      </div>
      <button type="button" onClick={() => toggle(current)} aria-pressed={pinned} title={t(pinned ? 'شيل التثبيت' : 'ثبّت الصفحة في القايمة')} className={`hidden min-h-10 shrink-0 items-center gap-1.5 lg:flex rounded-full border px-3 text-xs ${pinned ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-gray-200 text-gray-500 hover:bg-gray-100'}`}>
        <span aria-hidden>{pinned ? '★' : '☆'}</span>
        {t(pinned ? 'مثبتة' : 'ثبّت')}
      </button>
    </div>
  )
}

function Badge({ n }: { n?: number }) {
  return n ? <span className="absolute end-[18%] top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white tabular-nums">{n > 99 ? '99+' : n}</span> : null
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> }

/** الموبايل: شريط تحت بأربع أقسام، وزرار القايمة بيفتح شاشة كاملة بكل الصفحات متقسمة مجموعات */
export function MobileNav({ groups, name, role, children }: { groups: NavGroup[]; name: string; role?: string; children?: React.ReactNode }) {
  const t = useT()
  const { path, all, current, entry } = useHere(groups)
  const { pins } = usePins()
  const [open, setOpen] = useState(false)
  const [install, setInstall] = useState<InstallEvent | null>(null)
  const menuBtn = useRef<HTMLButtonElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)

  useEffect(() => setOpen(false), [path])
  useEffect(() => {
    if (!open) return
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtn.current?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        menuBtn.current?.focus()
      }
    }
    // لو الشاشة كبرت (لف التابلت) القايمة بتختفي، فالصفحة لازم ترجع تتحرك
    const wide = window.matchMedia('(min-width: 1024px)')
    const grow = () => wide.matches && setOpen(false)
    window.addEventListener('keydown', key)
    wide.addEventListener('change', grow)
    return () => {
      document.body.style.overflow = before
      window.removeEventListener('keydown', key)
      wide.removeEventListener('change', grow)
    }
  }, [open])
  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault()
      try {
        if (localStorage.getItem('install:hide') === '1') return
      } catch {
        /* التخزين مقفول */
      }
      setInstall(e as InstallEvent)
    }
    window.addEventListener('beforeinstallprompt', h)
    return () => window.removeEventListener('beforeinstallprompt', h)
  }, [])

  const pinned = pins.map((h) => all.find((p) => p.href === h)).filter((p): p is NavPage => !!p)
  const entries = groups.flatMap((g) => g.entries)
  type Tab = { key: string; href: string; icon: string; label: string; badge?: number; on: boolean }
  const tabs: Tab[] = pinned.map((p) => ({ key: p.href, href: p.href, icon: p.icon, label: p.label, on: current === p.href }))
  for (const id of ['home', 'cars', 'sales', 'crm', 'tasks', 'money', 'approve', 'chat', 'calendar', 'attendance']) {
    const e = entries.find((x) => x.id === id)
    if (e && !tabs.some((x) => x.href === e.pages[0].href)) tabs.push({ key: e.id, href: e.pages[0].href, icon: e.icon, label: id === 'crm' ? (groups.find((g) => g.id === 'clients')?.label ?? e.label) : e.label, badge: e.badge, on: entry?.id === e.id })
  }
  const bar = tabs.slice(0, 4)
  // تنبيه مستخبي جوه القايمة لو قسمه مش ظاهر في الشريط
  const hidden = entries.filter((e) => e.badge && !bar.some((b) => b.badge && b.href === e.pages[0].href)).reduce((a, e) => a + (e.badge ?? 0), 0)
  const cell = (on: boolean) => `relative flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 text-[11px] ${on ? 'bg-brand-50 font-bold text-brand-700' : 'font-medium text-gray-500'}`
  const tile = (p: NavPage, badge?: number) => (
    <Link key={p.href} href={p.href} onClick={() => setOpen(false)} aria-current={current === p.href ? 'page' : undefined} className={`relative flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border bg-white px-1.5 py-3 text-center text-xs leading-snug ${current === p.href ? 'border-brand-600 font-bold text-brand-700' : 'border-gray-200'}`}>
      <NavIcon name={p.icon} className="h-5 w-5 shrink-0" />
      <span>{p.label}</span>
      <Badge n={badge} />
    </Link>
  )
  const grid = 'grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6'

  return (
    <div className="lg:hidden print:hidden">
      {open && (
        <div role="dialog" aria-modal="true" aria-label={t('القايمة')} className="fixed inset-x-0 bottom-[calc(65px+env(safe-area-inset-bottom))] top-0 z-50 overflow-y-auto overscroll-contain bg-[var(--page)] px-4 pb-6 pt-[calc(1rem+env(safe-area-inset-top))]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 font-bold text-brand-700">{name.trim()[0] ?? '؟'}</span>
              <span className="min-w-0">
                <span className="block truncate font-bold">{name}</span>
                <span className="block text-xs text-gray-500">{role}</span>
              </span>
            </div>
            <button ref={closeBtn} type="button" onClick={() => setOpen(false)} className="min-h-10 shrink-0 rounded-xl border border-gray-300 bg-white px-4 text-sm font-semibold">
              {t('إغلاق')}
            </button>
          </div>
          {pinned.length > 0 && (
            <section>
              <h2 className="mb-2 mt-5 text-xs font-semibold text-gray-500">{t('المثبتة')}</h2>
              <div className={grid}>{pinned.map((p) => tile(p))}</div>
            </section>
          )}
          {groups.map((g) => (
            <section key={g.id}>
              <h2 className="mb-2 mt-5 text-xs font-semibold text-gray-500">{g.label}</h2>
              <div className={grid}>{g.entries.flatMap((e) => e.pages.map((p, i) => tile(p, i === 0 ? e.badge : undefined)))}</div>
            </section>
          ))}
          <div className="mt-6 space-y-2 border-t border-gray-200 pt-4">{children}</div>
        </div>
      )}

      {install && !open && (
        <div className="fixed inset-x-3 bottom-[calc(74px+env(safe-area-inset-bottom))] z-40 flex items-center gap-2 rounded-2xl bg-gray-900 p-2 ps-4 text-sm text-white shadow-xl dark:border dark:border-gray-300 dark:bg-white">
          <span className="flex-1">{t('ثبّت معرضك على موبايلك كتطبيق')}</span>
          <button
            type="button"
            className="min-h-10 rounded-xl bg-brand-600 px-4 font-semibold"
            onClick={async () => {
              await install.prompt().catch(() => {})
              setInstall(null)
            }}
          >
            {t('تثبيت')}
          </button>
          <button
            type="button"
            aria-label={t('إغلاق')}
            className="grid h-10 w-10 place-items-center"
            onClick={() => {
              setInstall(null)
              try {
                localStorage.setItem('install:hide', '1')
              } catch {
                /* التخزين مقفول */
              }
            }}
          >
            <NavIcon name="close" className="h-4 w-4" />
          </button>
        </div>
      )}

      <nav aria-label={t('التنقل السريع')} className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 gap-0.5 border-t border-gray-200 bg-white px-1 pb-[calc(6px+env(safe-area-inset-bottom))] pt-1.5">
        {bar.map((e) => (
          <Link key={e.key} href={e.href} onClick={() => setOpen(false)} aria-current={e.on ? 'page' : undefined} className={cell(e.on && !open)}>
            <NavIcon name={e.icon} className="h-[21px] w-[21px]" />
            <span className="max-w-full truncate">{e.label}</span>
            <Badge n={e.badge} />
          </Link>
        ))}
        <button ref={menuBtn} type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`${cell(open)} col-start-5`}>
          <NavIcon name="menu" className="h-[21px] w-[21px]" />
          <span>{t('القايمة')}</span>
          <Badge n={hidden} />
        </button>
      </nav>
    </div>
  )
}
