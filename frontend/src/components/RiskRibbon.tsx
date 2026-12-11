import { memo } from 'react'
import type { Checkpoint } from '../api/types'
import { formatMiles } from '../lib/format'
import { RISK } from '../lib/risk'
import { riskRuns } from '../lib/route'

const TICK_EVERY_MI = 250

interface Props {
  checkpoints: Checkpoint[]
  totalMi: number
  /** Width as a share of the longest route, so the three ribbons compare by distance. */
  scale: number
}

/**
 * The route as a strip, origin on the left, coloured by risk in travel order.
 * Notches mark every 250 miles, so length reads as distance.
 */
export const RiskRibbon = memo(function RiskRibbon({ checkpoints, totalMi, scale }: Props) {
  const runs = riskRuns(checkpoints, totalMi)
  const ticks = []
  for (let mile = TICK_EVERY_MI; mile < totalMi - 1; mile += TICK_EVERY_MI) ticks.push(mile)
  const description = runs
    .map(
      (run) =>
        `${RISK[run.level].label} from mile ${Math.round(run.start * totalMi)} to ${Math.round(run.end * totalMi)}`,
    )
    .join(', ')

  return (
    <div role="img" aria-label={`Risk along the route: ${description}`}>
      <div className="relative h-2.5" style={{ width: `${scale * 100}%` }}>
        <div className="flex h-full overflow-hidden rounded-[3px]">
          {runs.map((run) => (
            <span
              key={run.start}
              title={`${RISK[run.level].label}, ${formatMiles((run.end - run.start) * totalMi)}`}
              style={{ flexGrow: run.end - run.start, backgroundColor: RISK[run.level].color }}
            />
          ))}
        </div>
        {ticks.map((mile) => (
          <span
            key={mile}
            className="absolute inset-y-0 w-px bg-white/80"
            style={{ left: `${(mile / totalMi) * 100}%` }}
          />
        ))}
      </div>
      <div
        className="tabular mt-1 flex justify-between text-[10px] leading-none text-ink-3"
        style={{ width: `${scale * 100}%` }}
        aria-hidden
      >
        <span>0</span>
        <span>{formatMiles(totalMi)}</span>
      </div>
    </div>
  )
})
