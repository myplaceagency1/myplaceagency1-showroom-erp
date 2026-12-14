/** هيكل رمادي بيظهر لحد ما الصفحة تحمل بدل شاشة فاضية */
export default function Loading() {
  const bar = 'animate-pulse rounded-lg bg-gray-200/70'
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="mb-6 space-y-2">
        <div className={`${bar} h-7 w-56`} />
        <div className={`${bar} h-4 w-80 max-w-full`} />
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className={`${bar} h-4 w-24`} />
            <div className={`${bar} mt-3 h-7 w-32`} />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-gray-200 bg-white p-5">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="flex gap-4 border-b border-gray-100 py-3 last:border-0">
            <div className={`${bar} h-4 w-1/4`} />
            <div className={`${bar} h-4 w-1/3`} />
            <div className={`${bar} h-4 w-1/6`} />
          </div>
        ))}
      </div>
    </div>
  )
}
