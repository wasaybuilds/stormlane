import type { RiskLevel } from '../api/types'
import { RISK } from '../lib/risk'

/** Risk as a coloured pill. The label is always shown, so colour is never the only cue. */
export function RiskBadge({ level, compact = false }: { level: RiskLevel; compact?: boolean }) {
  const { label, color } = RISK[level]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
      style={{ backgroundColor: `${color}1f`, color }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      {label}
    </span>
  )
}
