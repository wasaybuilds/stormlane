import { useMutation } from '@tanstack/react-query'
import { lazy, Suspense, useCallback, useState } from 'react'
import { planTrip } from './api/client'
import type { Place } from './api/types'
import { CheckpointList } from './components/CheckpointList'
import { ForecastSlider } from './components/ForecastSlider'
import { Legend } from './components/Legend'
import { RouteCard } from './components/RouteCard'
import { TripForm, type Trip } from './components/TripForm'
import type { Metric } from './lib/heatmap'
import { routeName } from './lib/risk'

// MapLibre is most of the bundle; load it after the form is on screen.
const MapView = lazy(() =>
  import('./components/MapView').then((module) => ({ default: module.MapView })),
)

export default function App() {
  const [endpoints, setEndpoints] = useState<{ origin: Place; destination: Place } | null>(null)
  const [selectedRoute, setSelectedRoute] = useState(0)
  const [selectedCheckpoint, setSelectedCheckpoint] = useState<number | null>(null)
  const [hour, setHour] = useState(0)
  const [metric, setMetric] = useState<Metric>('risk')
  const [heatmapVisible, setHeatmapVisible] = useState(true)

  const planning = useMutation({
    mutationFn: (trip: Trip) => planTrip(trip.request),
    onSuccess: (plan) => {
      setSelectedRoute(plan.recommendation.route_index)
      setSelectedCheckpoint(null)
      setHour(0)
    },
  })
  const plan = planning.data ?? null
  const route = plan?.routes[selectedRoute]

  const { mutate } = planning
  const handleSubmit = useCallback(
    (trip: Trip) => {
      setEndpoints({ origin: trip.origin, destination: trip.destination })
      mutate(trip)
    },
    [mutate],
  )
  const selectRoute = useCallback((index: number) => {
    setSelectedRoute(index)
    setSelectedCheckpoint(null)
  }, [])
  const selectCheckpoint = useCallback((routeIndex: number, index: number) => {
    setSelectedRoute(routeIndex)
    setSelectedCheckpoint(index)
  }, [])
  // Only clears the checkpoint whose popup closed, so picking another one in
  // the same click is not undone.
  const closeCheckpoint = useCallback(
    (index: number) => setSelectedCheckpoint((current) => (current === index ? null : current)),
    [],
  )
  const selectCheckpointInList = useCallback((index: number) => setSelectedCheckpoint(index), [])

  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside className="order-2 flex flex-col border-slate-200 bg-[#f4f6f9] md:order-1 md:h-full md:w-[420px] md:shrink-0 md:overflow-y-auto md:border-r">
        <header className="border-b border-slate-200 bg-white px-5 py-4">
          <h1 className="text-lg font-extrabold tracking-tight">
            Storm<span className="text-accent">Lane</span>
          </h1>
          <p className="text-xs text-slate-500">Weather-aware truck routing</p>
        </header>

        <div className="border-b border-slate-200 bg-white px-5 py-4">
          <TripForm onSubmit={handleSubmit} busy={planning.isPending} />
        </div>

        <div className="flex-1 space-y-3 px-5 py-4" aria-live="polite">
          {planning.isError && (
            <p
              role="alert"
              className="rounded-lg border border-risk-severe/30 bg-risk-severe/10 px-3 py-2 text-sm text-risk-severe"
            >
              {planning.error.message}
            </p>
          )}

          {planning.isPending && (
            <div className="space-y-3" aria-label="Loading routes">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[118px] animate-pulse rounded-xl bg-slate-200/70" />
              ))}
            </div>
          )}

          {!plan && !planning.isPending && !planning.isError && (
            <p className="text-sm leading-relaxed text-slate-500">
              Enter a trip to compare up to three routes. Each one is checked against the forecast
              for the hour the truck will be there, then ranked by Severe miles, High miles, average
              risk and travel time.
            </p>
          )}

          {plan && !planning.isPending && (
            <>
              {!plan.recommendation.travel_advised && (
                <p
                  role="alert"
                  className="rounded-lg border border-risk-no-travel/30 bg-risk-no-travel/10 px-3 py-2 text-sm font-medium text-risk-no-travel"
                >
                  Do not travel at this departure time. Every route has No Travel conditions. The
                  least affected route is shown as recommended.
                </p>
              )}
              {plan.notice && (
                <p className="rounded-lg bg-slate-200/60 px-3 py-2 text-xs text-slate-600">
                  {plan.notice}
                </p>
              )}

              <section aria-label="Route options" className="space-y-3">
                {plan.routes.map((option) => (
                  <RouteCard
                    key={option.index}
                    route={option}
                    selected={option.index === selectedRoute}
                    recommended={option.index === plan.recommendation.route_index}
                    reason={plan.recommendation.reason}
                    onSelect={selectRoute}
                  />
                ))}
              </section>

              {route && (
                <section className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <h2 className="text-sm font-bold">
                    {routeName(route.index)} checkpoints
                    <span className="ml-2 font-normal text-slate-500">
                      every {plan.interval_mi} mi · {route.checkpoints.length} stops
                    </span>
                  </h2>
                  <div className="mt-1">
                    <CheckpointList
                      checkpoints={route.checkpoints}
                      selected={selectedCheckpoint}
                      onSelect={selectCheckpointInList}
                    />
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </aside>

      <main className="relative order-1 h-[58vh] shrink-0 md:order-2 md:h-full md:flex-1">
        <Suspense fallback={<div className="absolute inset-0 animate-pulse bg-slate-200" />}>
          <MapView
            plan={plan}
            origin={endpoints?.origin ?? null}
            destination={endpoints?.destination ?? null}
            selectedRoute={selectedRoute}
            selectedCheckpoint={selectedCheckpoint}
            onSelectRoute={selectRoute}
            onSelectCheckpoint={selectCheckpoint}
            onCloseCheckpoint={closeCheckpoint}
            hour={hour}
            metric={metric}
            heatmapVisible={heatmapVisible}
          />
        </Suspense>
        {plan && (
          <>
            <div className="pointer-events-none absolute top-3 right-3 left-14 flex justify-end md:left-auto">
              <div className="pointer-events-auto">
                <Legend />
              </div>
            </div>
            <div className="absolute right-3 bottom-8 left-3 mx-auto max-w-2xl">
              <ForecastSlider
                start={plan.heatmap.start}
                hours={plan.heatmap.hours}
                hour={hour}
                onHourChange={setHour}
                metric={metric}
                onMetricChange={setMetric}
                visible={heatmapVisible}
                onVisibleChange={setHeatmapVisible}
              />
            </div>
          </>
        )}
        {planning.isPending && (
          <div className="absolute inset-x-0 top-4 flex justify-center">
            <p className="rounded-full bg-ink px-4 py-2 text-xs font-medium text-white shadow-lg">
              Checking routes and weather…
            </p>
          </div>
        )}
      </main>
    </div>
  )
}
