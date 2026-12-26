'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** تحديث هادي كل شوية طول ما التبويب ظاهر */
export function AutoRefresh({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter()
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, seconds * 1000)
    return () => clearInterval(id)
  }, [router, seconds])
  return null
}
