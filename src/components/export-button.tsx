'use client'

import { useState } from 'react'
import { NavIcon } from './nav-icon'
import { exportTablesIn, pageTitle } from '@/lib/export-xlsx'

/** زرار إكسيل لأي جدول HTML عادي جوه العنصر اللي بيحتويه */
export function ExportButton({ label, target, name }: { label: string; target?: string; name?: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async (e) => {
        const root = target ? document.querySelector(target) : (e.currentTarget.closest('[data-export-root]') ?? document.querySelector('main'))
        if (!root?.querySelector('table')) return
        setBusy(true)
        try {
          await exportTablesIn(root, name ?? pageTitle())
        } finally {
          setBusy(false)
        }
      }}
      className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60 print:hidden"
    >
      <NavIcon name="excel" className="h-4 w-4 text-green-700" />
      {label}
    </button>
  )
}
