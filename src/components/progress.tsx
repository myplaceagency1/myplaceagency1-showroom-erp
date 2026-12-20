/** شريط تقدم للهدف: بيبقى أخضر لما يتحقق */
export function Progress({ done, target, label }: { done: number; target: number; label?: string }) {
  const pct = target > 0 ? Math.min(100, Math.round((done / target) * 100)) : done > 0 ? 100 : 0
  const color = pct >= 100 ? 'bg-green-500' : pct >= 60 ? 'bg-brand-600' : pct >= 30 ? 'bg-amber-500' : 'bg-red-500'
  return (
    <div>
      {label && (
        <div className="mb-1 flex items-baseline justify-between text-xs">
          <span className="text-gray-600">{label}</span>
          <span className="font-semibold tabular-nums">
            {done} / {target}
          </span>
        </div>
      )}
      <div className="h-2 overflow-hidden rounded-full bg-gray-200">
        <div className={`h-full rounded-full transition-colors ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
