'use client'

import { useEffect, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

/**
 * خط رفيع فوق بيبان وقت التنقل بين الصفحات.
 * بديل loading.tsx: كان بيخلي الـ redirect بعد حفظ أي فورم يعلّق على «جاري التنفيذ» مع إن الحفظ تم.
 */
export function TopLoader() {
  const path = usePathname()
  const sp = useSearchParams().toString()
  const [on, setOn] = useState(false)
  useEffect(() => setOn(false), [path, sp])
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.('a')
      if (!a?.href || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank' || a.origin !== location.origin) return
      if (a.pathname + a.search === location.pathname + location.search) return
      setOn(true)
      clearTimeout(id)
      id = setTimeout(() => setOn(false), 10000)
    }
    document.addEventListener('click', click)
    return () => {
      document.removeEventListener('click', click)
      clearTimeout(id)
    }
  }, [])
  return on ? <div aria-hidden className="fixed inset-x-0 top-0 z-[80] h-0.5 animate-pulse bg-brand-600 print:hidden" /> : null
}
