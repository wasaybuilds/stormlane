import type { Checkpoint } from '../api/types'
import { formatTime } from '../lib/format'
import { RISK } from '../lib/risk'

function element(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/** Popup body for a checkpoint. Built from DOM nodes, so no HTML is injected. */
export function checkpointPopup(checkpoint: Checkpoint, routeLabel: string): HTMLElement {
  const risk = RISK[checkpoint.level]
  const root = element('div', 'tabular min-w-[190px] text-xs text-ink')

  const header = element('div', 'flex items-center justify-between gap-3')
  header.append(
    element('span', 'font-bold', `${routeLabel} · mile ${Math.round(checkpoint.distance_mi)}`),
  )
  const badge = element('span', 'rounded-full px-2 py-0.5 text-[11px] font-semibold', risk.label)
  badge.style.backgroundColor = `${risk.color}1f`
  badge.style.color = risk.color
  header.append(badge)

  const rows: [string, string, number][] = [
    [
      'Wind',
      `${checkpoint.wind_mph.toFixed(0)} mph (gusts ${checkpoint.gust_mph.toFixed(0)})`,
      checkpoint.wind_level,
    ],
    ['Rain', `${checkpoint.rain_in_hr.toFixed(2)} in/hr`, checkpoint.rain_level],
    ['Snow', `${checkpoint.snow_in_hr.toFixed(2)} in/hr`, checkpoint.snow_level],
  ]
  const list = element('dl', 'mt-2 grid grid-cols-[auto_1fr_auto] gap-x-3 gap-y-1')
  for (const [name, reading, level] of rows) {
    const levelLabel = element('dd', 'text-right font-medium', RISK[level].label)
    levelLabel.style.color = RISK[level].color
    list.append(element('dt', 'text-slate-500', name), element('dd', '', reading), levelLabel)
  }

  root.append(
    header,
    element('div', 'mt-0.5 text-slate-500', `ETA ${formatTime(checkpoint.eta)}`),
    list,
  )
  if (checkpoint.load_rule) {
    root.append(
      element(
        'p',
        'mt-2 border-t border-slate-200 pt-2 text-slate-600',
        `${checkpoint.load_rule}.`,
      ),
    )
  }
  return root
}
