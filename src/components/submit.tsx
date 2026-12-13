'use client'

import { useT } from '@/components/i18n-client'
import { useFormStatus } from 'react-dom'

export function SubmitButton({
  children,
  variant = 'primary',
  confirm,
  className = '',
}: {
  children: React.ReactNode
  variant?: 'primary' | 'secondary' | 'danger'
  confirm?: string
  className?: string
}) {
  const t = useT()
  const { pending } = useFormStatus()
  const styles = {
    primary: 'bg-brand-600 text-white hover:bg-brand-700',
    secondary: 'bg-white text-gray-800 border border-gray-300 hover:bg-gray-50',
    danger: 'bg-white text-red-700 border border-red-300 hover:bg-red-50',
  }[variant]
  return (
    <button
      type="submit"
      disabled={pending}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault()
      }}
      className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${styles} ${className}`}
    >
      {pending ? t('جاري التنفيذ…') : children}
    </button>
  )
}
