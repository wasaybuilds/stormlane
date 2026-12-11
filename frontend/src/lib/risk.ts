import type { LevelKey, RiskLevel } from '../api/types'

export interface RiskMeta {
  level: RiskLevel
  key: LevelKey
  label: string
  color: string
}

/** Indexed by level. Colours match the --color-risk-* theme tokens. */
export const RISK: readonly RiskMeta[] = [
  { level: 0, key: 'low', label: 'Low', color: '#2f9e62' },
  { level: 1, key: 'moderate', label: 'Moderate', color: '#d9a400' },
  { level: 2, key: 'high', label: 'High', color: '#ec7a1c' },
  { level: 3, key: 'severe', label: 'Severe', color: '#d63a2f' },
  { level: 4, key: 'no_travel', label: 'No Travel', color: '#7b2aa8' },
]

export const ROUTE_NAMES = ['Route A', 'Route B', 'Route C'] as const

export function routeName(index: number): string {
  return ROUTE_NAMES[index] ?? `Route ${index + 1}`
}
