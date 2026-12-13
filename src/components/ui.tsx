import { getT } from '@/lib/i18n'
import Link from 'next/link'
import { NavIcon } from './nav-icon'
import type { Tone } from '@/lib/labels'

export const inputCls =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100'

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: React.ReactNode
  subtitle?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-gray-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Card({
  title,
  actions,
  children,
  className = '',
}: {
  title?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-xl border border-gray-200 bg-white ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-5 py-3">
          {title && <h2 className="font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}
    </label>
  )
}

export function Badge({ tone = 'gray', children }: { tone?: Tone; children: React.ReactNode }) {
  const t = {
    gray: 'bg-gray-100 text-gray-700',
    green: 'bg-green-50 text-green-700',
    amber: 'bg-amber-50 text-amber-800',
    blue: 'bg-brand-50 text-brand-700',
    red: 'bg-red-50 text-red-700',
  }[tone]
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${t}`}>{children}</span>
}

const statTone = {
  blue: 'bg-brand-50 text-brand-700',
  green: 'bg-green-50 text-green-700',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-700',
  gray: 'bg-gray-100 text-gray-600',
}

export function Stat({
  label,
  value,
  hint,
  icon,
  tone = 'blue',
  href,
}: {
  label: string
  value: React.ReactNode
  hint?: string
  icon?: string
  tone?: keyof typeof statTone
  href?: string
}) {
  const body = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm text-gray-500">{label}</div>
        <div className="mt-2 text-2xl font-bold tabular-nums">{value}</div>
        {hint && <div className="mt-1 text-xs text-gray-500">{hint}</div>}
      </div>
      {icon && (
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${statTone[tone]}`}>
          <NavIcon name={icon} />
        </span>
      )}
    </div>
  )
  const cls = 'block rounded-2xl border border-gray-200 bg-white p-5 transition'
  return href ? (
    <Link href={href} className={`${cls} hover:-translate-y-0.5 hover:shadow-md`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

export async function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: boolean }) {
  const t = await getT()
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-start text-gray-500">
            {head.map((h) => (
              <th key={h} className="whitespace-nowrap px-3 py-2 text-start font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">{children}</tbody>
      </table>
      {empty && <p className="py-8 text-center text-sm text-gray-500">{t('لسه مفيش بيانات')}</p>}
    </div>
  )
}

export function Td({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <td className={`whitespace-nowrap px-3 py-2.5 ${className}`}>{children}</td>
}

export function LinkButton({
  href,
  children,
  variant = 'primary',
  className = '',
}: {
  href: string
  children: React.ReactNode
  variant?: 'primary' | 'secondary'
  className?: string
}) {
  const s =
    variant === 'primary'
      ? 'bg-brand-600 text-white hover:bg-brand-700'
      : 'bg-white text-gray-800 border border-gray-300 hover:bg-gray-50'
  return (
    <Link href={href} className={`inline-flex items-center rounded-lg px-4 py-2 text-sm font-semibold ${s} ${className}`}>
      {children}
    </Link>
  )
}

export async function Flash({ sp }: { sp: { error?: string; ok?: string } }) {
  const t = await getT()
  if (sp.error)
    return (
      <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{t(sp.error)}</div>
    )
  if (sp.ok)
    return (
      <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{t(sp.ok)}</div>
    )
  return null
}

export function Money({ v, className = '' }: { v: number | string | null | undefined; className?: string }) {
  const n = Number(v ?? 0)
  return (
    <span className={`tabular-nums ${n < 0 ? 'text-red-700' : ''} ${className}`}>
      {new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n)}
    </span>
  )
}

export type SP = Promise<Record<string, string | undefined>>
