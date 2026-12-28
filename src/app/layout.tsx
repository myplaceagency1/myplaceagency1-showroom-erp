import type { Metadata, Viewport } from 'next'
import './globals.css'
import { getLang, getT } from '@/lib/i18n'
import { I18nProvider } from '@/components/i18n-client'
import { getTheme, themeScript } from '@/lib/theme'

// cover علشان الشريط اللي تحت يعرف مساحة زرار الآيفون
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return {
    title: t('سيستم المعارض'),
    description: t('إدارة معارض العربيات: المخزون والحسابات والمبيعات'),
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang()
  const theme = await getTheme()
  return (
    <html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className={theme === 'dark' ? 'dark' : undefined} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <I18nProvider lang={lang}>{children}</I18nProvider>
      </body>
    </html>
  )
}
