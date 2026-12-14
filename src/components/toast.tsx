'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

/** رسالة نجاح صغيرة في الركن بتختفي لوحدها وتشيل ?ok من الرابط */
export function Toast({ text }: { text: string }) {
  const [shown, setShown] = useState(true)
  const router = useRouter()
  const path = usePathname()
  const sp = useSearchParams()
  useEffect(() => {
    const id = setTimeout(() => setShown(false), 3500)
    const p = new URLSearchParams(sp.toString())
    if (p.has('ok')) {
      p.delete('ok')
      const qs = p.toString()
      router.replace(qs ? `${path}?${qs}` : path, { scroll: false })
    }
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  if (!shown) return null
  return (
    <div role="status" className="fixed bottom-5 start-1/2 z-[70] flex -translate-x-1/2 items-center gap-2.5 rounded-xl bg-gray-900 px-4 py-3 text-sm font-medium text-white shadow-xl rtl:translate-x-1/2 print:hidden">
      <svg viewBox="0 0 24 24" className="h-5 w-5 text-green-400" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
      {text}
    </div>
  )
}
