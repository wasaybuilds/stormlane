import { memo, useMemo } from 'react'
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Checkpoint } from '../api/types'
import { formatTime } from '../lib/format'
import { RISK } from '../lib/risk'

export type Condition = 'wind' | 'rain' | 'snow'

/** Lower edge of Moderate, High, Severe and No Travel, as in the risk rules. */
const THRESHOLDS: Record<Condition, readonly number[]> = {
  wind: [25, 35, 45, 55],
  rain: [0.1, 0.25, 0.5, 1.0],
  snow: [0.5, 1.0, 2.0, 3.0],
}
const UNIT: Record<Condition, string> = { wind: 'mph', rain: 'in/hr', snow: 'in/hr' }
const AXIS = { fontSize: 10, fill: '#667085' }

interface Point {
  index: number
  mile: number
  eta: string
  value: number
  gust: number
  level: number
}

interface Props {
  checkpoints: Checkpoint[]
  condition: Condition
  selected: number | null
  onSelect: (index: number) => void
}

/** One condition plotted against distance, with the risk thresholds drawn in. */
export const ConditionsChart = memo(function ConditionsChart({
  checkpoints,
  condition,
  selected,
  onSelect,
}: Props) {
  const data = useMemo<Point[]>(
    () =>
      checkpoints.map((c) => ({
        index: c.index,
        mile: c.distance_mi,
        eta: c.eta,
        value:
          condition === 'wind' ? c.wind_mph : condition === 'rain' ? c.rain_in_hr : c.snow_in_hr,
        gust: c.gust_mph,
        level:
          condition === 'wind' ? c.wind_level : condition === 'rain' ? c.rain_level : c.snow_level,
      })),
    [checkpoints, condition],
  )

  const thresholds = THRESHOLDS[condition]
  const peak = Math.max(...data.map((d) => (condition === 'wind' ? d.gust : d.value)), 0)
  // Always show the first threshold, so a calm route still reads against a limit.
  const headroom = Math.max(peak * 1.15, thresholds[0] * 1.2)
  // Round the wind axis up to a whole ten so its ticks are clean.
  const top = condition === 'wind' ? Math.ceil(headroom / 10) * 10 : headroom
  const selectedMile = selected === null ? null : checkpoints[selected]?.distance_mi

  return (
    <div
      role="img"
      aria-label={`${condition} along the route, peak ${peak.toFixed(condition === 'wind' ? 0 : 2)} ${UNIT[condition]}`}
    >
      <ResponsiveContainer width="100%" height={220}>
        <ComposedChart
          data={data}
          margin={{ top: 10, right: 58, bottom: 0, left: -14 }}
          onClick={(state) => {
            const mile = Number(state?.activeLabel)
            const hit = data.find((d) => d.mile === mile)
            if (hit) onSelect(hit.index)
          }}
        >
          <CartesianGrid vertical={false} stroke="#e4e7ec" />
          <XAxis
            dataKey="mile"
            type="number"
            domain={[0, 'dataMax']}
            tick={AXIS}
            tickLine={false}
            axisLine={{ stroke: '#cfd4dc' }}
            tickFormatter={(mile: number) => `${Math.round(mile)}`}
            unit=" mi"
          />
          <YAxis
            domain={[0, top]}
            tick={AXIS}
            tickLine={false}
            axisLine={false}
            width={44}
            tickFormatter={(v: number) =>
              condition === 'wind' ? `${Math.round(v)}` : v.toFixed(1)
            }
          />
          {thresholds.map((value, i) =>
            value <= top ? (
              <ReferenceLine
                key={value}
                y={value}
                stroke={RISK[i + 1].color}
                strokeDasharray="4 3"
                label={{
                  value: RISK[i + 1].label,
                  position: 'right',
                  fontSize: 10,
                  fill: RISK[i + 1].text,
                }}
              />
            ) : null,
          )}
          {condition === 'wind' ? (
            <>
              <Area
                dataKey="gust"
                type="monotone"
                stroke="none"
                fill="#2b59e8"
                fillOpacity={0.1}
                isAnimationActive={false}
              />
              <Line
                dataKey="value"
                type="monotone"
                stroke="#0e1524"
                strokeWidth={1.5}
                dot={false}
                activeDot={{ r: 4, fill: '#2b59e8', stroke: '#fff', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </>
          ) : (
            <Bar dataKey="value" fill="#2b59e8" radius={[2, 2, 0, 0]} isAnimationActive={false} />
          )}
          {selectedMile !== null && selectedMile !== undefined && (
            <ReferenceLine x={selectedMile} stroke="#2b59e8" strokeWidth={1.5} />
          )}
          <Tooltip
            cursor={{ stroke: '#cfd4dc' }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as Point | undefined
              if (!active || !point) return null
              return (
                <div className="tabular rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-float">
                  <p className="font-medium">
                    Mile {Math.round(point.mile)}
                    <span className="ml-1.5 font-normal text-ink-3">{formatTime(point.eta)}</span>
                  </p>
                  <p className="text-ink-2">
                    {condition === 'wind'
                      ? `${point.value.toFixed(0)} mph, gusts ${point.gust.toFixed(0)}`
                      : `${point.value.toFixed(2)} in/hr`}
                    <span className="ml-1.5 font-medium" style={{ color: RISK[point.level].text }}>
                      {RISK[point.level].label}
                    </span>
                  </p>
                </div>
              )
            }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
})
