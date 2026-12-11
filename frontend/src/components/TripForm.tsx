import { ArrowRight, CircleAlert, CircleDot, LoaderCircle, MapPin } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { IntervalMi, Place, PlanRequest } from '../api/types'
import { toLocalInputValue } from '../lib/format'
import { PlaceInput } from './PlaceInput'
import { Button } from './ui/Button'
import { Segmented } from './ui/Segmented'

const INTERVALS = [
  { value: '10', label: '10 mi' },
  { value: '25', label: '25 mi' },
  { value: '50', label: '50 mi' },
] as const
const MAX_DAYS_AHEAD = 12
const MAX_LOAD_LB = 150_000

const EXAMPLES: readonly { origin: Place; destination: Place }[] = [
  {
    origin: { label: 'Chicago, IL', lat: 41.8781, lon: -87.6298 },
    destination: { label: 'Denver, CO', lat: 39.7392, lon: -104.9903 },
  },
  {
    origin: { label: 'Seattle, WA', lat: 47.6062, lon: -122.3321 },
    destination: { label: 'Minneapolis, MN', lat: 44.9778, lon: -93.265 },
  },
  {
    origin: { label: 'Dallas, TX', lat: 32.7767, lon: -96.797 },
    destination: { label: 'Atlanta, GA', lat: 33.749, lon: -84.388 },
  },
]

export interface Trip {
  origin: Place
  destination: Place
  request: PlanRequest
}

function defaultDeparture(): string {
  const date = new Date(Date.now() + 30 * 60_000)
  date.setMinutes(Math.ceil(date.getMinutes() / 15) * 15, 0, 0)
  return toLocalInputValue(date)
}

const inputClass =
  'h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-[13px] transition-[border-color,box-shadow] duration-150 outline-none hover:border-line-strong focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-soft)]'
const labelClass = 'mb-1.5 block text-xs font-medium text-ink-2'

interface Props {
  onSubmit: (trip: Trip) => void
  busy: boolean
  /** ISO time of the trip being shown. The departure box follows it when it changes. */
  plannedDeparture?: string | null
}

export function TripForm({ onSubmit, busy, plannedDeparture = null }: Props) {
  const [origin, setOrigin] = useState<Place | null>(null)
  const [destination, setDestination] = useState<Place | null>(null)
  // Bumped when an example is applied, so the place boxes pick up the new text.
  const [exampleCount, setExampleCount] = useState(0)
  const [departure, setDeparture] = useState(defaultDeparture)
  // A trip planned from outside the form (a suggested departure) updates the box.
  const [seenDeparture, setSeenDeparture] = useState(plannedDeparture)
  if (plannedDeparture !== seenDeparture) {
    setSeenDeparture(plannedDeparture)
    if (plannedDeparture) setDeparture(toLocalInputValue(new Date(plannedDeparture)))
  }
  const [loadLb, setLoadLb] = useState('40000')
  const [interval, setInterval] = useState<IntervalMi>(25)
  const [error, setError] = useState<string | null>(null)
  // Picker limits, fixed when the form mounts. The server validates the real value.
  const [limits] = useState(() => {
    const now = Date.now()
    return {
      min: toLocalInputValue(new Date(now)),
      max: toLocalInputValue(new Date(now + MAX_DAYS_AHEAD * 86_400_000)),
    }
  })

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const load = Number(loadLb)
    const departureDate = new Date(departure)
    if (!origin || !destination) {
      setError('Choose an origin and a destination from the suggestions.')
      return
    }
    if (Number.isNaN(departureDate.getTime())) {
      setError('Enter a departure date and time.')
      return
    }
    if (loadLb.trim() === '' || !Number.isFinite(load) || load < 0 || load > MAX_LOAD_LB) {
      setError(`Enter a load weight between 0 and ${MAX_LOAD_LB.toLocaleString()} lb.`)
      return
    }
    setError(null)
    onSubmit({
      origin,
      destination,
      request: {
        origin: { lat: origin.lat, lon: origin.lon },
        destination: { lat: destination.lat, lon: destination.lon },
        departure: departureDate.toISOString(),
        load_lb: load,
        interval_mi: interval,
      },
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
      <PlaceInput
        key={`origin-${exampleCount}`}
        label="Origin"
        placeholder="City or address"
        icon={CircleDot}
        value={origin}
        onChange={setOrigin}
      />
      <PlaceInput
        key={`destination-${exampleCount}`}
        label="Destination"
        placeholder="City or address"
        icon={MapPin}
        value={destination}
        onChange={setDestination}
      />

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-ink-3">Try</span>
        {EXAMPLES.map((example) => (
          <button
            key={example.origin.label}
            type="button"
            onClick={() => {
              setOrigin(example.origin)
              setDestination(example.destination)
              setExampleCount((count) => count + 1)
              setError(null)
            }}
            className="inline-flex h-6 items-center gap-1 rounded-md border border-line px-1.5 text-xs pointer-coarse:h-10 pointer-coarse:px-2.5 text-ink-2 transition-colors duration-150 hover:border-line-strong hover:bg-subtle hover:text-ink"
          >
            {example.origin.label.split(',')[0]}
            <ArrowRight className="size-3 text-ink-3" aria-hidden />
            {example.destination.label.split(',')[0]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:max-lg:grid-cols-2 sm:max-lg:gap-3">
        <div>
          <label htmlFor="departure" className={labelClass}>
            Departure
          </label>
          <input
            id="departure"
            type="datetime-local"
            value={departure}
            min={limits.min}
            max={limits.max}
            onChange={(event) => setDeparture(event.target.value)}
            className={`${inputClass} tabular`}
          />
        </div>
        <div>
          <label htmlFor="load" className={labelClass}>
            Load weight
          </label>
          <div className="relative">
            <input
              id="load"
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_LOAD_LB}
              step={500}
              value={loadLb}
              onChange={(event) => setLoadLb(event.target.value)}
              aria-describedby="load-unit"
              className={`${inputClass} tabular pr-8`}
            />
            <span
              id="load-unit"
              className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-ink-3"
            >
              lb
            </span>
          </div>
        </div>
      </div>

      <div>
        <span className={labelClass} id="interval-label">
          Check weather every
        </span>
        <Segmented
          label="Check weather every"
          value={String(interval) as (typeof INTERVALS)[number]['value']}
          onChange={(value) => setInterval(Number(value) as IntervalMi)}
          options={INTERVALS}
          className="flex w-full"
        />
      </div>

      {error && (
        <p role="alert" className="flex items-start gap-1.5 text-xs text-danger">
          <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      )}

      <Button type="submit" variant="primary" disabled={busy} className="w-full">
        {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
        {busy ? 'Checking routes and weather…' : 'Find safest route'}
      </Button>
    </form>
  )
}
