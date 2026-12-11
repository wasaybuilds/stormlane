import { ArrowRight, Check, OctagonAlert } from 'lucide-react'
import type { Place, TripPlan } from '../api/types'
import { formatTime } from '../lib/format'
import { routeName } from '../lib/risk'

interface Props {
  plan: TripPlan | null
  origin: Place | null
  destination: Place | null
}

/** App bar: brand, the planned trip, and the plan's verdict. */
export function AppHeader({ plan, origin, destination }: Props) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-5 border-b border-shell-line bg-shell px-4 text-xs text-shell-text">
      <div className="flex shrink-0 items-center gap-2.5">
        <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
          <rect width="24" height="24" rx="6" fill="#fff" />
          <path
            d="M6.5 17.5c4-.8 2.6-4.6 5.5-5.5s3-4.6 6-5.5"
            fill="none"
            stroke="#0b111d"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
        <span className="text-sm font-semibold tracking-[-0.01em] text-white">StormLane</span>
        {!plan && <span className="hidden sm:inline">Weather-aware truck routing</span>}
      </div>

      {plan && origin && destination && (
        <p className="tabular hidden min-w-0 items-center gap-3 border-l border-shell-line pl-5 md:flex">
          <span className="flex min-w-0 items-center gap-1.5 font-medium text-white">
            <span className="truncate">{origin.label}</span>
            <ArrowRight className="size-3.5 shrink-0 text-shell-text" aria-hidden />
            <span className="truncate">{destination.label}</span>
          </span>
          <span className="shrink-0">Departs {formatTime(plan.departure)}</span>
          <span className="shrink-0">{plan.load_lb.toLocaleString()} lb</span>
        </p>
      )}

      {plan &&
        (plan.recommendation.travel_advised ? (
          <p className="ml-auto flex shrink-0 items-center gap-1.5 font-medium text-white">
            <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
            {routeName(plan.recommendation.route_index)} recommended
          </p>
        ) : (
          <p className="ml-auto flex shrink-0 items-center gap-1.5 rounded-md bg-risk-no-travel px-2 py-1 font-medium text-white">
            <OctagonAlert className="size-3.5" aria-hidden />
            Do not travel at this departure time
          </p>
        ))}
    </header>
  )
}
