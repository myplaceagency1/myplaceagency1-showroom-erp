'use client'

import { useState } from 'react'
import { useT } from './i18n-client'

type Theme = 'light' | 'dark' | 'system'
const ICONS: Record<Theme, React.ReactNode> = {
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  dark: <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />,
  system: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
}
const OPTIONS: [Theme, string][] = [
  ['light', 'فاتح'],
  ['dark', 'داكن'],
  ['system', 'زي الجهاز'],
]

declare global {
  interface Window {
    __setTheme?: (t: Theme) => void
  }
}

export function ThemeSwitch({ initial, compact = false }: { initial: Theme; compact?: boolean }) {
  const t = useT()
  const [theme, setTheme] = useState<Theme>(initial)
  const pick = (v: Theme) => {
    setTheme(v)
    window.__setTheme?.(v)
  }
  return (
    <div
      role="radiogroup"
      aria-label={t('شكل الواجهة')}
      className={`flex rounded-lg border border-gray-200 p-0.5 text-sm ${compact ? '' : 'w-full'}`}
    >
      {OPTIONS.map(([v, label]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={theme === v}
          title={t(label)}
          onClick={() => pick(v)}
          className={`flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 transition ${
            theme === v ? 'bg-brand-50 font-semibold text-brand-700' : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0" aria-hidden>
            {ICONS[v]}
          </svg>
          {!compact && <span className="text-xs">{t(label)}</span>}
        </button>
      ))}
    </div>
  )
}
