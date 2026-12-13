'use client'

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
      <p className="font-semibold">حصلت مشكلة وإحنا بنحمل الصفحة.</p>
      <p className="mt-1">{error.message}</p>
      <button onClick={reset} className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5">
        حاول تاني
      </button>
    </div>
  )
}
