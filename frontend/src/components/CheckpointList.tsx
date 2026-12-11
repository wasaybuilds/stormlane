import { memo, useEffect, useRef } from 'react'
import type { Checkpoint } from '../api/types'
import { formatRate, formatTime } from '../lib/format'
import { RiskBadge } from './RiskBadge'

interface Props {
  checkpoints: Checkpoint[]
  selected: number | null
  onSelect: (index: number) => void
}

export const CheckpointList = memo(function CheckpointList({
  checkpoints,
  selected,
  onSelect,
}: Props) {
  const selectedRow = useRef<HTMLTableRowElement>(null)

  useEffect(() => {
    selectedRow.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  return (
    <table className="tabular w-full text-left text-xs">
      <thead className="text-[11px] tracking-wide text-slate-500 uppercase">
        <tr className="border-b border-slate-200">
          <th scope="col" className="py-2 pr-2 font-semibold">
            Mile
          </th>
          <th scope="col" className="py-2 pr-2 font-semibold">
            ETA
          </th>
          <th
            scope="col"
            className="py-2 pr-2 text-right font-semibold"
            title="Sustained wind, mph"
          >
            Wind
          </th>
          <th
            scope="col"
            className="py-2 pr-2 text-right font-semibold"
            title="Rain, inches per hour"
          >
            Rain
          </th>
          <th
            scope="col"
            className="py-2 pr-2 text-right font-semibold"
            title="Snow, inches per hour"
          >
            Snow
          </th>
          <th scope="col" className="py-2 font-semibold">
            Risk
          </th>
        </tr>
      </thead>
      <tbody>
        {checkpoints.map((checkpoint) => {
          const isSelected = checkpoint.index === selected
          return (
            <tr
              key={checkpoint.index}
              ref={isSelected ? selectedRow : undefined}
              tabIndex={0}
              aria-selected={isSelected}
              onClick={() => onSelect(checkpoint.index)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelect(checkpoint.index)
                }
              }}
              className={`cursor-pointer border-b border-slate-100 outline-none focus-visible:bg-accent/10 ${
                isSelected ? 'bg-accent/10' : 'hover:bg-slate-50'
              }`}
            >
              <td className="py-1.5 pr-2 font-medium">{Math.round(checkpoint.distance_mi)}</td>
              <td className="py-1.5 pr-2 whitespace-nowrap text-slate-600">
                {formatTime(checkpoint.eta)}
              </td>
              <td className="py-1.5 pr-2 text-right">{Math.round(checkpoint.wind_mph)}</td>
              <td className="py-1.5 pr-2 text-right">{formatRate(checkpoint.rain_in_hr)}</td>
              <td className="py-1.5 pr-2 text-right">{formatRate(checkpoint.snow_in_hr)}</td>
              <td className="py-1.5">
                <RiskBadge level={checkpoint.level} compact />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
})
