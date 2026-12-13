import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'سيستم المعارض',
  description: 'إدارة معارض العربيات: المخزون والحسابات والمبيعات',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  )
}
