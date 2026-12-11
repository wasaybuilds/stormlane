import { ArrowRight, Pencil } from 'lucide-react'
import { formatTime } from '../lib/format'
import type { Trip } from './TripForm'

/** The planned trip on one line, shown on small screens in place of the form. */
export function TripSummary({ trip, onEdit }: { trip: Trip; onEdit: () => void }) {
  const { request } = trip
  return (
    <button
      type="button"
      onClick={onEdit}
      className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-150 hover:bg-subtle active:bg-line"
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold">
          <span className="truncate">{trip.origin.label}</span>
          <ArrowRight className="size-3.5 shrink-0 text-ink-3" aria-hidden />
          <span className="truncate">{trip.destination.label}</span>
        </span>
        <span className="tabular mt-0.5 block truncate text-xs text-ink-2">
          {formatTime(request.departure)} · {request.load_lb.toLocaleString()} lb · every{' '}
          {request.interval_mi} mi
        </span>
      </span>
      <span className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium">
        <Pencil className="size-3.5" aria-hidden />
        Edit
      </span>
    </button>
  )
}
