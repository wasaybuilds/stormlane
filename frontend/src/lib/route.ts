import type { Checkpoint, RiskLevel } from '../api/types'
import { RISK } from './risk'

/** A stretch of route at one risk level; start and end are fractions 0..1. */
export interface RiskRun {
  start: number
  end: number
  level: RiskLevel
}

/**
 * The route as consecutive stretches of equal risk. Each checkpoint covers
 * the road halfway back to the previous checkpoint and halfway on to the
 * next, matching how the backend totals miles per level.
 */
export function riskRuns(checkpoints: Checkpoint[], totalMi: number): RiskRun[] {
  const runs: RiskRun[] = []
  checkpoints.forEach((checkpoint, i) => {
    const current = runs[runs.length - 1]
    if (!current) {
      runs.push({ start: 0, end: 1, level: checkpoint.level })
      return
    }
    if (checkpoint.level === current.level) return
    const boundary = (checkpoints[i - 1].distance_mi + checkpoint.distance_mi) / 2 / totalMi
    if (boundary <= current.start || boundary >= 1) return
    current.end = boundary
    runs.push({ start: boundary, end: 1, level: checkpoint.level })
  })
  return runs
}

/** Colour stops for a MapLibre `line-gradient`, as [fraction, colour] pairs. */
export function riskStops(checkpoints: Checkpoint[], totalMi: number): [number, string][] {
  return riskRuns(checkpoints, totalMi).map((run) => [run.start, RISK[run.level].color])
}

/** A `step` expression over line-progress built from `riskStops`. */
export function riskGradient(checkpoints: Checkpoint[], totalMi: number): unknown[] {
  const stops = riskStops(checkpoints, totalMi)
  const fallback = RISK[0].color
  const first = stops[0]?.[1] ?? fallback
  const last = stops[stops.length - 1]?.[1] ?? fallback
  // `step` needs at least one stop, so close the line with its last colour.
  return ['step', ['line-progress'], first, ...stops.slice(1).flat(), 1, last]
}

/** Position `fraction` (0..1) of the way along a line of [lon, lat] points. */
export function pointAlong(line: [number, number][], fraction: number): [number, number] {
  if (line.length === 0) return [0, 0]
  if (fraction <= 0) return line[0]
  if (fraction >= 1) return line[line.length - 1]

  const lengths = [0]
  for (let i = 1; i < line.length; i++) {
    // Flat distance is enough to place a marker between nearby vertices.
    const scale = Math.cos((line[i][1] * Math.PI) / 180)
    lengths.push(
      lengths[i - 1] +
        Math.hypot((line[i][0] - line[i - 1][0]) * scale, line[i][1] - line[i - 1][1]),
    )
  }
  const target = lengths[lengths.length - 1] * fraction
  let i = 1
  while (lengths[i] < target) i++
  const leg = lengths[i] - lengths[i - 1]
  const t = leg === 0 ? 0 : (target - lengths[i - 1]) / leg
  return [
    line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t,
    line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t,
  ]
}

/**
 * How far along the route the truck is at `timeMs`, as a fraction of its
 * length, read from the checkpoint ETAs. Null before departure or after arrival.
 */
export function progressAt(
  checkpoints: readonly Pick<Checkpoint, 'distance_mi' | 'eta'>[],
  timeMs: number,
): number | null {
  const last = checkpoints.at(-1)
  if (!last || last.distance_mi <= 0) return null
  for (let i = 1; i < checkpoints.length; i++) {
    const before = Date.parse(checkpoints[i - 1].eta)
    const after = Date.parse(checkpoints[i].eta)
    if (timeMs < before) return null
    if (timeMs <= after) {
      const t = after === before ? 0 : (timeMs - before) / (after - before)
      const from = checkpoints[i - 1].distance_mi
      return (from + (checkpoints[i].distance_mi - from) * t) / last.distance_mi
    }
  }
  return null
}
