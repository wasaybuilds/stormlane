import { RISK } from '../lib/risk'

export function Legend() {
  return (
    <ul
      aria-label="Weather risk levels"
      className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-1.5 text-[11px] font-medium text-ink-2 shadow-float"
    >
      {RISK.map(({ key, label, color }) => (
        <li key={key} className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  )
}
