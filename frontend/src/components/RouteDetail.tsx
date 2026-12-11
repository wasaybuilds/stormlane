import { useState } from 'react'
import type { RoutePlan, TripPlan } from '../api/types'
import { formatDuration, formatMiles, formatTime } from '../lib/format'
import { routeName } from '../lib/risk'
import { CheckpointTable } from './CheckpointTable'
import { ConditionsChart, type Condition } from './ConditionsChart'
import { RiskBadge } from './RiskBadge'
import { Segmented } from './ui/Segmented'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/Tabs'

const CONDITIONS = [
  { value: 'wind', label: 'Wind' },
  { value: 'rain', label: 'Rain' },
  { value: 'snow', label: 'Snow' },
] as const

interface Props {
  plan: TripPlan
  route: RoutePlan
  selectedCheckpoint: number | null
  onSelectCheckpoint: (index: number) => void
}

/** Everything about the selected route: its figures, conditions and checkpoints. */
export function RouteDetail({ plan, route, selectedCheckpoint, onSelectCheckpoint }: Props) {
  const [condition, setCondition] = useState<Condition>('wind')
  const { summary } = route
  const recommended = route.index === plan.recommendation.route_index
  const facts = [
    ['Travel time', formatDuration(summary.duration_s)],
    ['Distance', formatMiles(summary.distance_mi)],
    ['Arrives', formatTime(summary.arrival)],
    ['Average risk', `${summary.average_risk.toFixed(2)} of 4`],
  ]

  return (
    <section
      aria-label={`${routeName(route.index)} details`}
      className="flex flex-col lg:min-h-0 lg:flex-1"
    >
      <div className="px-4 pt-4">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold">{routeName(route.index)}</h2>
          <RiskBadge level={summary.worst_level} />
        </div>
        {recommended && <p className="mt-1 text-xs text-ink-2">{plan.recommendation.reason}.</p>}
        <dl className="tabular mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
          {facts.map(([term, value]) => (
            <div key={term}>
              <dt className="text-xs text-ink-3">{term}</dt>
              <dd className="text-[13px] font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <Tabs defaultValue="checkpoints" className="mt-3 flex flex-col lg:min-h-0 lg:flex-1">
        <TabsList className="px-4">
          <TabsTrigger value="checkpoints">
            Checkpoints
            <span className="tabular ml-1.5 text-ink-3">{route.checkpoints.length}</span>
          </TabsTrigger>
          <TabsTrigger value="conditions">Conditions</TabsTrigger>
        </TabsList>

        <TabsContent
          value="checkpoints"
          className="px-2 pb-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
        >
          <CheckpointTable
            key={route.index}
            checkpoints={route.checkpoints}
            selected={selectedCheckpoint}
            onSelect={onSelectCheckpoint}
          />
        </TabsContent>

        <TabsContent
          value="conditions"
          className="px-4 py-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-ink-2">
              Forecast at each checkpoint for the hour the truck arrives. Every {plan.interval_mi}{' '}
              mi.
            </p>
            <Segmented
              label="Condition"
              size="sm"
              value={condition}
              onChange={setCondition}
              options={CONDITIONS}
              className="shrink-0"
            />
          </div>
          <div className="mt-2">
            <ConditionsChart
              checkpoints={route.checkpoints}
              condition={condition}
              selected={selectedCheckpoint}
              onSelect={onSelectCheckpoint}
            />
          </div>
          <p className="mt-2 text-xs text-ink-3">
            {condition === 'wind'
              ? 'Line: sustained wind. Shaded: gusts. Dashed lines are the risk limits.'
              : 'Dashed lines are the risk limits.'}{' '}
            Select a point to see it on the map.
          </p>
        </TabsContent>
      </Tabs>
    </section>
  )
}
