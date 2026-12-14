'use client'

import { useT } from './i18n-client'

export function PrintButton({ label = 'طباعة' }: { label?: string }) {
  const t = useT()
  return (
    <button onClick={() => window.print()} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-50 print:hidden">
      🖨 {t(label)}
    </button>
  )
}
