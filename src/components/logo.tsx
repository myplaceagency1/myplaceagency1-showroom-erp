/**
 * شعار «معرضك»: حرف m بيرسم سقف عربية وزجاجها الأمامي،
 * والنقطة فانوس قدام، والخط تحت هو الطريق.
 */
export function LogoMark({ className = 'h-9 w-9', dark = false }: { className?: string; dark?: boolean }) {
  const bg = dark ? '#0d1117' : '#ee1b31'
  const accent = dark ? '#ee1b31' : '#0d1117'
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="15" fill={bg} />
      <path
        d="M13 43V31q0-10 9.5-10T32 31v12M32 31q0-10 9.5-10c5.5 0 8.2 3.4 10.5 10v12"
        fill="none"
        stroke="#fff"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="52" cy="43" r="3.4" fill={accent} />
      <path d="M10 51h30" stroke={accent} strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  )
}

export function Wordmark({ lang, className = '' }: { lang: 'ar' | 'en'; className?: string }) {
  return <span className={`font-extrabold tracking-tight ${className}`}>{lang === 'en' ? 'Maaradak' : 'معرضك'}</span>
}
