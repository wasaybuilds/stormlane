import { RISK } from '../lib/risk'

export function Legend() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
      <p className="mb-1 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
        Weather risk
      </p>
      <ul className="flex gap-3 text-[11px] font-medium md:flex-col md:gap-1">
        {RISK.map(({ key, label, color }) => (
          <li key={key} className="flex items-center gap-1.5 whitespace-nowrap">
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: color }}
              aria-hidden
            />
            {label}
          </li>
        ))}
      </ul>
    </div>
  )
}
