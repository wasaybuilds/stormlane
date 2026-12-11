import { useMutation } from '@tanstack/react-query'
import { CircleAlert, Info, OctagonAlert } from 'lucide-react'
import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
import { planTrip } from './api/client'
import { AppHeader } from './components/AppHeader'
import { DepartureAdvice } from './components/DepartureAdvice'
import { ForecastDock } from './components/ForecastDock'
import { Legend } from './components/Legend'
import { RouteCard } from './components/RouteCard'
import { RouteDetail } from './components/RouteDetail'
import { TripForm, type Trip } from './components/TripForm'
import { cn } from './lib/cn'
import type { Metric } from './lib/heatmap'
import { routeName } from './lib/risk'

// MapLibre is most of the bundle; load it after the form is on screen.
const MapView = lazy(() =>
  import('./components/MapView').then((module) => ({ default: module.MapView })),
)

const RANKING = [
  'Fewest No Travel miles',
  'Fewest Severe miles',
  'Fewest High miles',
  'Lowest average risk',
  'Shortest travel time',
]

export default function App() {
  const [trip, setTrip] = useState<Trip | null>(null)
  const endpoints = trip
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
  const plan = planning.isPending ? null : (planning.data ?? null)
  const route = plan?.routes[selectedRoute]
  const longestMi = plan ? Math.max(...plan.routes.map((r) => r.summary.distance_mi)) : 0
  // The recommended route leads; the rest keep the provider's order.
  const orderedRoutes = useMemo(() => {
    if (!plan) return []
    const best = plan.recommendation.route_index
    return [...plan.routes].sort((a, b) => Number(b.index === best) - Number(a.index === best))
  }, [plan])

  const { mutate } = planning
  const handleSubmit = useCallback(
    (trip: Trip) => {
      setTrip(trip)
      mutate(trip)
    },
    [mutate],
  )
  // Plan the same trip again for a suggested departure time.
  const planAt = useCallback(
    (departure: string) => {
      if (trip) handleSubmit({ ...trip, request: { ...trip.request, departure } })
    },
    [trip, handleSubmit],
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
  const selectCheckpointInPanel = useCallback((index: number) => setSelectedCheckpoint(index), [])

  return (
    <div className="flex min-h-full flex-col lg:h-full">
      <AppHeader
        plan={plan}
        origin={endpoints?.origin ?? null}
        destination={endpoints?.destination ?? null}
      />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Trip: always in reach, so a new departure or load is one edit away. */}
        <aside className="shrink-0 border-line bg-surface max-lg:border-b lg:w-[320px] lg:overflow-y-auto lg:border-r">
          <section aria-label="Trip" className="p-4">
            <h1 className="mb-3.5 text-sm font-semibold">Plan a trip</h1>
            <TripForm
              onSubmit={handleSubmit}
              busy={planning.isPending}
              plannedDeparture={trip?.request.departure ?? null}
            />
          </section>
          <section
            className={cn(
              'border-t border-line p-4 text-[13px] text-ink-2',
              // On small screens the results follow the form directly.
              (plan || planning.isPending) && 'max-lg:hidden',
            )}
          >
            <h2 className="font-semibold text-ink">How routes are ranked</h2>
            <p className="mt-1.5">
              Each route is checked against the forecast for the hour the truck reaches each
              checkpoint, then ranked in this order:
            </p>
            <ol className="mt-3 space-y-1.5">
              {RANKING.map((criterion, i) => (
                <li key={criterion} className="flex items-center gap-2.5">
                  <span className="tabular grid size-5 place-items-center rounded-md bg-subtle text-[11px] font-medium">
                    {i + 1}
                  </span>
                  {criterion}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-ink-3">
              Wind limits tighten for loads over 30,000 lb and 40,000 lb.
            </p>
          </section>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* Comparison: the routes side by side, recommended first. */}
          {(plan || planning.isPending || planning.isError) && (
            <section
              aria-label="Route options"
              aria-live="polite"
              className="shrink-0 border-b border-line bg-canvas p-3"
            >
              {planning.isError && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger/6 px-3 py-2.5 text-[13px] text-danger"
                >
                  <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {planning.error.message}
                </p>
              )}
              {planning.isPending && (
                <div className="grid gap-3 md:grid-cols-3" aria-label="Loading routes">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-[118px] animate-pulse rounded-lg bg-line/70" />
                  ))}
                </div>
              )}
              {plan && (
                <div className="panel-in space-y-2.5">
                  {!plan.recommendation.travel_advised && (
                    <p
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-risk-no-travel/30 bg-risk-no-travel/8 px-3 py-2.5 text-[13px] text-[#5b229a]"
                    >
                      <OctagonAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>
                        <strong className="font-semibold">
                          Do not travel at this departure time.
                        </strong>{' '}
                        Every route has No Travel conditions.{' '}
                        {routeName(plan.recommendation.route_index)} is the least affected.
                      </span>
                    </p>
                  )}
                  {plan.departure_advice && (
                    <DepartureAdvice advice={plan.departure_advice} onPlan={planAt} />
                  )}
                  {plan.notice && (
                    <p className="flex items-center gap-2 text-xs text-ink-2">
                      <Info className="size-3.5 shrink-0" aria-hidden />
                      {plan.notice}
                    </p>
                  )}
                  <div className="grid gap-3 md:grid-cols-3">
                    {orderedRoutes.map((option) => (
                      <RouteCard
                        key={option.index}
                        route={option}
                        selected={option.index === selectedRoute}
                        recommended={option.index === plan.recommendation.route_index}
                        travelAdvised={plan.recommendation.travel_advised}
                        longestMi={longestMi}
                        onSelect={selectRoute}
                      />
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <main className="relative h-[62vh] min-w-0 shrink-0 lg:h-auto lg:flex-1">
              <Suspense fallback={<div className="absolute inset-0 animate-pulse bg-subtle" />}>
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
                  <div className="pointer-events-none absolute top-2.5 right-2.5 left-14 flex justify-end">
                    <div className="pointer-events-auto max-w-full overflow-x-auto rounded-lg">
                      <Legend />
                    </div>
                  </div>
                  <div className="absolute right-3 bottom-7 left-3 mx-auto max-w-[620px]">
                    <ForecastDock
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
                <div className="absolute inset-x-0 top-3 flex justify-center">
                  <p className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-medium text-white shadow-float">
                    Checking routes and weather…
                  </p>
                </div>
              )}
            </main>

            {plan && route && (
              <aside className="panel-in flex min-h-0 shrink-0 flex-col border-line bg-surface max-lg:border-t lg:w-[400px] lg:border-l">
                <RouteDetail
                  plan={plan}
                  route={route}
                  selectedCheckpoint={selectedCheckpoint}
                  onSelectCheckpoint={selectCheckpointInPanel}
                />
              </aside>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
