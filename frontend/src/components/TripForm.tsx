import { useState, type FormEvent } from 'react'
import type { IntervalMi, Place, PlanRequest } from '../api/types'
import { toLocalInputValue } from '../lib/format'
import { PlaceInput } from './PlaceInput'

const INTERVALS: readonly IntervalMi[] = [10, 25, 50]
const MAX_DAYS_AHEAD = 12
const MAX_LOAD_LB = 150_000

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
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/20'

export function TripForm({ onSubmit, busy }: { onSubmit: (trip: Trip) => void; busy: boolean }) {
  const [origin, setOrigin] = useState<Place | null>(null)
  const [destination, setDestination] = useState<Place | null>(null)
  const [departure, setDeparture] = useState(defaultDeparture)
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
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      <PlaceInput
        label="Origin"
        placeholder="City or address"
        value={origin}
        onChange={setOrigin}
      />
      <PlaceInput
        label="Destination"
        placeholder="City or address"
        value={destination}
        onChange={setDestination}
      />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="departure" className="mb-1 block text-xs font-semibold text-slate-600">
            Departure
          </label>
          <input
            id="departure"
            type="datetime-local"
            value={departure}
            min={limits.min}
            max={limits.max}
            onChange={(event) => setDeparture(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="load" className="mb-1 block text-xs font-semibold text-slate-600">
            Load weight (lb)
          </label>
          <input
            id="load"
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_LOAD_LB}
            step={500}
            value={loadLb}
            onChange={(event) => setLoadLb(event.target.value)}
            className={`${inputClass} tabular`}
          />
        </div>
      </div>

      <fieldset>
        <legend className="mb-1 text-xs font-semibold text-slate-600">Check weather every</legend>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
          {INTERVALS.map((miles) => (
            <label
              key={miles}
              className={`cursor-pointer rounded-md py-1.5 text-center text-sm font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-accent/40 ${
                interval === miles ? 'bg-white text-ink shadow-sm' : 'text-slate-500 hover:text-ink'
              }`}
            >
              <input
                type="radio"
                name="interval"
                value={miles}
                checked={interval === miles}
                onChange={() => setInterval(miles)}
                className="sr-only"
              />
              {miles} mi
            </label>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-risk-severe">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:cursor-wait disabled:opacity-70"
      >
        {busy ? 'Checking routes and weather…' : 'Find safest route'}
      </button>
    </form>
  )
}
