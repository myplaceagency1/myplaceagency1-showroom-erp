/** عربية سيدان مرسومة بالكود (تصميم أصلي)، لونها بيتغير من المتغيرات --paint-1 و --paint-2 */
export function Car({ id = 'car', className = '' }: { id?: string; className?: string }) {
  const body = `${id}-body`
  const glass = `${id}-glass`
  const rim = `${id}-rim`
  return (
    <svg viewBox="0 0 820 300" className={className} aria-hidden>
      <defs>
        <linearGradient id={body} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--paint-hi, #ff8a8a)' }} />
          <stop offset=".28" style={{ stopColor: 'var(--paint-1, #e11d2e)' }} />
          <stop offset=".62" style={{ stopColor: 'var(--paint-2, #6b0a14)' }} />
          <stop offset="1" stopColor="#0b0b0d" />
        </linearGradient>
        <linearGradient id={glass} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9fb4c8" stopOpacity=".55" />
          <stop offset=".45" stopColor="#1b2633" />
          <stop offset="1" stopColor="#05080c" />
        </linearGradient>
        <radialGradient id={rim} cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#f3f4f6" />
          <stop offset=".55" stopColor="#9ca3af" />
          <stop offset="1" stopColor="#374151" />
        </radialGradient>
      </defs>

      {/* الجسم */}
      <path
        d="M52 206c-2-20 8-33 34-39l118-21c44-34 96-56 168-60l120-2c58 2 104 22 150 56l66 10c30 5 50 20 52 44l-2 22c0 6-4 9-10 9H62c-6 0-10-4-10-10Z"
        fill={`url(#${body})`}
      />
      {/* خط اللمعة على الجنب */}
      <path d="M86 186c120-10 380-16 650-4" stroke="#fff" strokeOpacity=".28" strokeWidth="2" fill="none" />
      <path d="M210 152c150-10 330-12 470-2" stroke="#fff" strokeOpacity=".18" strokeWidth="1.5" fill="none" />
      {/* الإزاز */}
      <path d="M226 148c40-30 86-48 148-51l108-1c50 2 90 19 126 46Z" fill={`url(#${glass})`} />
      <path d="M452 97v51" stroke="#0b0b0d" strokeWidth="9" />
      <path d="M244 140c30-20 64-32 104-36" stroke="#fff" strokeOpacity=".35" strokeWidth="3" strokeLinecap="round" fill="none" />
      {/* الأبواب والأوكر */}
      <path d="M452 152v62M300 152l-6 62" stroke="#000" strokeOpacity=".35" strokeWidth="1.5" />
      <rect x="400" y="166" width="26" height="5" rx="2.5" fill="#000" opacity=".45" />
      <rect x="560" y="166" width="26" height="5" rx="2.5" fill="#000" opacity=".45" />
      {/* الفانوس الأمامي والخلفي */}
      <path data-headlight d="M60 176c10-6 26-10 44-11l-6 14c-14 2-28 2-38 0Z" fill="#fff7d6" />
      <path d="M752 168l26 4c4 8 4 14 2 20l-30-6Z" fill="#ff2b3d" />
      {/* الشبكة */}
      <rect x="58" y="196" width="40" height="8" rx="3" fill="#0b0b0d" opacity=".8" />

      {/* بيوت العجل */}
      <circle cx="196" cy="226" r="54" fill="#0b0b0d" />
      <circle cx="634" cy="226" r="54" fill="#0b0b0d" />
      {[196, 634].map((cx) => (
        <g key={cx} className="lp-wheel" style={{ transformOrigin: `${cx}px 226px` }}>
          <circle cx={cx} cy="226" r="46" fill="#111214" />
          <circle cx={cx} cy="226" r="31" fill={`url(#${rim})`} />
          {[0, 72, 144, 216, 288].map((a) => (
            <rect
              key={a}
              x={cx - 3.5}
              y={226 - 29}
              width="7"
              height="24"
              rx="3"
              fill="#2b2f36"
              transform={`rotate(${a} ${cx} 226)`}
            />
          ))}
          <circle cx={cx} cy="226" r="8" fill="#1f2937" />
          <circle cx={cx} cy="226" r="3" fill="#d1d5db" />
        </g>
      ))}
    </svg>
  )
}
