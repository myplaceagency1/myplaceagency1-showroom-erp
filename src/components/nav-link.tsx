'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { NavIcon } from './nav-icon'

/** رابط في القايمة الجانبية الغامقة */
export function NavLink({ href, icon, children, badge }: { href: string; icon?: string; children: React.ReactNode; badge?: number }) {
  const path = usePathname()
  // الأقسام اللي ليها رابط خاص بيها جوه قسم تاني
  const own = ['/crm/activity', '/crm/targets', '/cars/consignment', '/platform/bulletin']
  const active = path === href || (path.startsWith(href + '/') && !own.some((o) => o !== href && o.startsWith(href + '/') && path.startsWith(o)))
  return (
    <Link
      href={href}
      onClick={() => {
        const box = document.getElementById('nav-toggle') as HTMLInputElement | null
        if (box) box.checked = false
      }}
      className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
        active ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'
      }`}
    >
      {active && <span className="absolute inset-y-2 start-0 w-1 rounded-full bg-ignite-500" />}
      {icon && <NavIcon name={icon} className={`h-5 w-5 shrink-0 ${active ? 'text-ignite-400' : 'text-slate-500 group-hover:text-slate-300'}`} />}
      <span className="flex-1 truncate">{children}</span>
      {!!badge && <span className="rounded-full bg-ignite-500 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">{badge}</span>}
    </Link>
  )
}
