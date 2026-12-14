'use client'

import { useT } from './i18n-client'
import { NavIcon } from './nav-icon'

export function PrintButton({ label = 'طباعة' }: { label?: string }) {
  const t = useT()
  return (
    <button
      onClick={() => window.print()}
      className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-50 print:hidden"
    >
      <NavIcon name="print" className="h-4 w-4" />
      {t(label)}
    </button>
  )
}
