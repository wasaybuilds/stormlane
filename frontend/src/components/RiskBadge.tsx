import type { RiskLevel } from '../api/types'
import { RISK } from '../lib/risk'

/** Risk as a labelled pill. The label is always shown, so colour is never the only cue. */
export function RiskBadge({ level }: { level: RiskLevel }) {
  const { label, color, text } = RISK[level]
  return (
    <span
      className="inline-flex h-5 items-center gap-1.5 rounded-md px-1.5 text-[11px] font-medium whitespace-nowrap"
      style={{ backgroundColor: `${color}1f`, color: text }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      {label}
    </span>
  )
}
