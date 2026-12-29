'use client'

import { useState } from 'react'

/** اختيار بين أكتر من قسم في الفورم؛ القسم المخفي بيتشال من الفورم كله */
export function Switcher({
  name,
  options,
  defaultValue,
}: {
  name: string
  defaultValue: string
  options: { value: string; label: string; content: React.ReactNode }[]
}) {
  const [v, setV] = useState(defaultValue)
  return (
    <div>
      <div className="mb-4 flex w-fit max-w-full flex-wrap rounded-lg border border-gray-300 bg-gray-50 p-1">
        {options.map((o) => (
          <label
            key={o.value}
            className={`cursor-pointer rounded-md px-4 py-1.5 text-sm font-semibold ${
              v === o.value ? 'bg-white text-brand-700 shadow-sm' : 'text-gray-600'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={v === o.value}
              onChange={() => setV(o.value)}
              className="sr-only"
            />
            {o.label}
          </label>
        ))}
      </div>
      {options.map((o) => (v === o.value ? <div key={o.value}>{o.content}</div> : null))}
    </div>
  )
}
