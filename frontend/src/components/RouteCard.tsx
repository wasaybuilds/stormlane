import { memo } from 'react'
import type { RoutePlan } from '../api/types'
import { formatDuration, formatMiles, formatTime } from '../lib/format'
import { RISK, routeName } from '../lib/risk'
import { RiskBadge } from './RiskBadge'

interface Props {
  route: RoutePlan
  selected: boolean
  recommended: boolean
  reason: string
  onSelect: (index: number) => void
}

export const RouteCard = memo(function RouteCard({
  route,
  selected,
  recommended,
  reason,
  onSelect,
}: Props) {
  const { summary } = route
  const risky = RISK.filter(({ key, level }) => level > 0 && summary.miles_by_level[key] > 0)

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(route.index)}
      className={`w-full rounded-xl border bg-white p-3.5 text-left transition-shadow focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none ${
        selected ? 'border-accent shadow-md ring-1 ring-accent' : 'border-slate-200 hover:shadow-sm'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold">{routeName(route.index)}</span>
          {recommended && (
            <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-white">
              Recommended
            </span>
          )}
        </div>
        <RiskBadge level={summary.worst_level} compact />
      </div>

      <div className="tabular mt-2 flex items-baseline gap-3">
        <span className="text-xl font-bold">{formatDuration(summary.duration_s)}</span>
        <span className="text-sm text-slate-500">{formatMiles(summary.distance_mi)}</span>
        <span className="ml-auto text-xs text-slate-500">Arrive {formatTime(summary.arrival)}</span>
      </div>

      <div
        className="mt-3 flex h-2 overflow-hidden rounded-full bg-slate-100"
        role="img"
        aria-label={RISK.map(
          ({ key, label }) => `${label} ${formatMiles(summary.miles_by_level[key])}`,
        ).join(', ')}
      >
        {RISK.map(({ key, color }) => (
          <span
            key={key}
            style={{ flexGrow: summary.miles_by_level[key], backgroundColor: color }}
          />
        ))}
      </div>

      <div className="tabular mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
        {risky.length === 0 ? (
          <span>Low risk for the whole trip</span>
        ) : (
          risky.map(({ key, label, color }) => (
            <span key={key} className="inline-flex items-center gap-1">
              <span className="size-2 rounded-sm" style={{ backgroundColor: color }} aria-hidden />
              {label} {formatMiles(summary.miles_by_level[key])}
            </span>
          ))
        )}
        <span className="ml-auto">Avg risk {summary.average_risk.toFixed(2)}</span>
      </div>

      {recommended && <p className="mt-2 text-xs font-medium text-slate-700">{reason}</p>}
    </button>
  )
})
