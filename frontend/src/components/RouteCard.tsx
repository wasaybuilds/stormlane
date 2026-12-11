import { Check } from 'lucide-react'
import { memo } from 'react'
import type { RoutePlan } from '../api/types'
import { cn } from '../lib/cn'
import { formatDuration, formatMiles, formatTime } from '../lib/format'
import { RISK, routeName } from '../lib/risk'
import { RiskBadge } from './RiskBadge'
import { RiskRibbon } from './RiskRibbon'

interface Props {
  route: RoutePlan
  selected: boolean
  recommended: boolean
  /** False when even the recommended route has No Travel conditions. */
  travelAdvised: boolean
  /** Longest route distance, for scaling the ribbons against each other. */
  longestMi: number
  onSelect: (index: number) => void
}

export const RouteCard = memo(function RouteCard({
  route,
  selected,
  recommended,
  travelAdvised,
  longestMi,
  onSelect,
}: Props) {
  const { summary } = route
  const risky = RISK.filter(({ key, level }) => level > 0 && summary.miles_by_level[key] > 0)

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(route.index)}
      className={cn(
        'w-full rounded-lg border bg-surface text-left transition-[border-color,box-shadow,background-color] duration-150',
        'h-full px-3.5 py-3 max-md:py-2.5',
        selected
          ? 'border-accent shadow-[0_0_0_3px_var(--color-accent-soft)]'
          : 'border-line hover:border-line-strong hover:bg-[#fcfcfd]',
      )}
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[13px] font-semibold whitespace-nowrap">
            {routeName(route.index)}
          </span>
          <RiskBadge level={summary.worst_level} />
          {recommended &&
            (travelAdvised ? (
              <span className="inline-flex h-5 items-center gap-1 rounded-md bg-ink px-1.5 text-[11px] font-medium text-white">
                <Check className="size-3" strokeWidth={2.5} aria-hidden />
                Recommended
              </span>
            ) : (
              <span className="inline-flex h-5 items-center rounded-md border border-line-strong px-1.5 text-[11px] font-medium text-ink-2">
                Least affected
              </span>
            ))}
        </div>
        <span className="tabular shrink-0 text-[15px] leading-5 font-semibold tracking-[-0.01em] whitespace-nowrap">
          {formatDuration(summary.duration_s)}
        </span>
      </div>

      <div className="mt-2.5">
        <RiskRibbon
          checkpoints={route.checkpoints}
          totalMi={summary.distance_mi}
          scale={summary.distance_mi / longestMi}
        />
      </div>

      <div className="tabular mt-2 flex items-start gap-3 text-xs text-ink-2">
        <div className="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1">
          {risky.length === 0 ? (
            <span>Low risk for the whole trip</span>
          ) : (
            risky.map(({ key, label, color }) => (
              <span key={key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="size-2 rounded-xs"
                  style={{ backgroundColor: color }}
                  aria-hidden
                />
                {label} {formatMiles(summary.miles_by_level[key])}
              </span>
            ))
          )}
        </div>
        <span className="shrink-0 text-ink-3">Arrives {formatTime(summary.arrival)}</span>
      </div>
      <p className="tabular mt-1 text-xs text-ink-3 max-md:hidden">
        Average risk {summary.average_risk.toFixed(2)} on a 0 to 4 scale
      </p>
    </button>
  )
})
