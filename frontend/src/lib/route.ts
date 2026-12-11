import type { Checkpoint } from '../api/types'
import { RISK } from './risk'

/**
 * Colour stops for a MapLibre `line-gradient`, as [fraction, colour] pairs.
 * Each checkpoint colours the road halfway back to the previous checkpoint
 * and halfway on to the next, matching how the backend totals miles per level.
 */
export function riskStops(checkpoints: Checkpoint[], totalMi: number): [number, string][] {
  const stops: [number, string][] = []
  checkpoints.forEach((checkpoint, i) => {
    const color = RISK[checkpoint.level].color
    if (i === 0) {
      stops.push([0, color])
      return
    }
    if (color === stops[stops.length - 1][1]) return
    const boundary = (checkpoints[i - 1].distance_mi + checkpoint.distance_mi) / 2 / totalMi
    if (boundary > stops[stops.length - 1][0] && boundary < 1) stops.push([boundary, color])
  })
  return stops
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
