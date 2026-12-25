'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { NavIcon } from './nav-icon'

type Item = { href: string; label: string; icon: string; badge?: number }
const isOn = (path: string, href: string) => path === href || (href !== '/platform' && path.startsWith(href + '/'))

export function PlatformSide({ items }: { items: Item[] }) {
  const path = usePathname()
  return (
    <nav className="space-y-1">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={isOn(path, i.href) ? 'page' : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium ${isOn(path, i.href) ? 'bg-gray-100 font-semibold text-gray-900' : 'text-gray-600 hover:bg-gray-50'}`}
        >
          <NavIcon name={i.icon} className="h-5 w-5 shrink-0" />
          <span className="flex-1">{i.label}</span>
          {!!i.badge && <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-bold tabular-nums text-gray-800">{i.badge}</span>}
        </Link>
      ))}
    </nav>
  )
}

export function PlatformBar({ items, label }: { items: Item[]; label: string }) {
  const path = usePathname()
  return (
    <nav aria-label={label} className="fixed inset-x-0 bottom-0 z-30 flex border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={isOn(path, i.href) ? 'page' : undefined}
          className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${isOn(path, i.href) ? 'font-bold text-gray-900' : 'text-gray-500'}`}
        >
          <NavIcon name={i.icon} className="h-5 w-5" />
          {i.label}
          {!!i.badge && <span className="absolute top-1.5 ms-8 h-2 w-2 rounded-full bg-brand-600" />}
        </Link>
      ))}
    </nav>
  )
}
