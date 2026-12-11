import { ArrowRight, Clock } from 'lucide-react'
import type { DepartureAdvice as Advice } from '../api/types'
import { formatTime } from '../lib/format'
import { RISK, routeName } from '../lib/risk'
import { Button } from './ui/Button'

interface Props {
  advice: Advice
  onPlan: (departure: string) => void
}

/** Offers a later, safer departure and plans the trip for it in one click. */
export function DepartureAdvice({ advice, onPlan }: Props) {
  const later = advice.delay_h === 1 ? '1 hour later' : `${advice.delay_h} hours later`
  return (
    <div className="flex items-center gap-x-4 gap-y-2 rounded-lg border border-accent/25 bg-accent-soft px-3 py-2.5 text-[13px] max-md:gap-x-2.5 max-md:py-2 md:flex-wrap">
      <Clock className="size-4 shrink-0 text-accent" aria-hidden />
      <p className="min-w-0 flex-1 text-ink md:basis-64">
        <strong className="font-semibold">Safer if you leave {formatTime(advice.departure)}</strong>{' '}
        <span className="text-ink-2 max-md:hidden">
          ({later}). {routeName(advice.route_index)} would be {RISK[advice.worst_level].label} risk
          at worst, going by this forecast and today&apos;s travel times.
        </span>
        <span className="block text-ink-2 md:hidden">
          {routeName(advice.route_index)}, {RISK[advice.worst_level].label} at worst
        </span>
      </p>
      <Button size="sm" onClick={() => onPlan(advice.departure)}>
        Plan for that time
        <ArrowRight className="size-3.5" aria-hidden />
      </Button>
    </div>
  )
}
