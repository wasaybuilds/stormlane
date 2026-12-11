import type { LevelKey, RiskLevel } from '../api/types'

export interface RiskMeta {
  level: RiskLevel
  key: LevelKey
  label: string
  /** Fill colour for lines, dots and ribbons. Matches the --color-risk-* tokens. */
  color: string
  /** Darker tone for label text, at least 4.5:1 on white and on the badge tint. */
  text: string
}

/** Indexed by level. */
export const RISK: readonly RiskMeta[] = [
  { level: 0, key: 'low', label: 'Low', color: '#1c9a55', text: '#116236' },
  { level: 1, key: 'moderate', label: 'Moderate', color: '#c99400', text: '#775600' },
  { level: 2, key: 'high', label: 'High', color: '#e56a17', text: '#9c4306' },
  { level: 3, key: 'severe', label: 'Severe', color: '#d5352b', text: '#a8231b' },
  { level: 4, key: 'no_travel', label: 'No Travel', color: '#7a33c4', text: '#5b229a' },
]

export const ROUTE_LETTERS = ['A', 'B', 'C'] as const

export function routeLetter(index: number): string {
  return ROUTE_LETTERS[index] ?? String(index + 1)
}

export function routeName(index: number): string {
  return `Route ${routeLetter(index)}`
}
