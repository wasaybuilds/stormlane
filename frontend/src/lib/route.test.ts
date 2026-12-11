import { describe, expect, it } from 'vitest'
import type { Checkpoint, RiskLevel } from '../api/types'
import { RISK } from './risk'
import { pointAlong, riskGradient, riskRuns, riskStops } from './route'

function checkpoints(levels: RiskLevel[], spacingMi = 25): Checkpoint[] {
  return levels.map((level, index) => ({
    index,
    lat: 40,
    lon: -100,
    distance_mi: index * spacingMi,
    eta: '2026-01-10T08:00:00+00:00',
    wind_mph: 0,
    gust_mph: 0,
    rain_in_hr: 0,
    snow_in_hr: 0,
    level,
    wind_level: level,
    rain_level: 0,
    snow_level: 0,
    drivers: [],
    load_rule: null,
  }))
}

const [low, , high, severe] = RISK.map((risk) => risk.color)

describe('riskRuns', () => {
  it('covers the whole route with consecutive stretches', () => {
    expect(riskRuns(checkpoints([0, 0, 2, 3, 0]), 100)).toEqual([
      { start: 0, end: 0.375, level: 0 },
      { start: 0.375, end: 0.625, level: 2 },
      { start: 0.625, end: 0.875, level: 3 },
      { start: 0.875, end: 1, level: 0 },
    ])
  })

  it('is empty without checkpoints', () => {
    expect(riskRuns([], 100)).toEqual([])
  })
})

describe('riskStops', () => {
  it('changes colour halfway between checkpoints of different levels', () => {
    // Checkpoints at 0, 25, 50, 75 and 100 miles.
    expect(riskStops(checkpoints([0, 0, 2, 3, 0]), 100)).toEqual([
      [0, low],
      [0.375, high],
      [0.625, severe],
      [0.875, low],
    ])
  })

  it('is a single stop when the whole route is one level', () => {
    expect(riskStops(checkpoints([0, 0, 0]), 50)).toEqual([[0, low]])
  })
})

describe('riskGradient', () => {
  it('builds a step expression that ends on the last colour', () => {
    expect(riskGradient(checkpoints([0, 2]), 25)).toEqual([
      'step',
      ['line-progress'],
      low,
      0.5,
      high,
      1,
      high,
    ])
  })

  it('handles a route with one level', () => {
    expect(riskGradient(checkpoints([0, 0]), 25)).toEqual(['step', ['line-progress'], low, 1, low])
  })
})

describe('pointAlong', () => {
  const line: [number, number][] = [
    [0, 0],
    [0, 1],
    [0, 3],
  ]

  it('returns the ends for 0 and 1', () => {
    expect(pointAlong(line, 0)).toEqual([0, 0])
    expect(pointAlong(line, 1)).toEqual([0, 3])
    expect(pointAlong(line, 1.4)).toEqual([0, 3])
  })

  it('interpolates by distance, not by vertex count', () => {
    expect(pointAlong(line, 0.5)[1]).toBeCloseTo(1.5)
    expect(pointAlong(line, 1 / 3)[1]).toBeCloseTo(1)
  })
})
