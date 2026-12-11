import { describe, expect, it } from 'vitest'
import type { Heatmap } from '../api/types'
import { heatmapFeatures, intensity, weightProperty } from './heatmap'

describe('intensity', () => {
  it.each([
    ['wind', 0, 0],
    ['wind', 12.5, 0.125],
    ['wind', 25, 0.25],
    ['wind', 35, 0.5],
    ['wind', 40, 0.625],
    ['wind', 45, 0.75],
    ['wind', 55, 1],
    ['wind', 80, 1],
    ['rain', 0.1, 0.25],
    ['rain', 0.25, 0.5],
    ['rain', 0.75, 0.875],
    ['snow', 0.5, 0.25],
    ['snow', 3, 1],
  ] as const)('puts %s %d at %d', (metric, value, expected) => {
    expect(intensity(metric, value)).toBeCloseTo(expected)
  })
})

describe('heatmapFeatures', () => {
  const heatmap: Heatmap = {
    start: '2026-01-10T08:00:00+00:00',
    hours: 2,
    lat_step_deg: 0.5,
    lon_step_deg: 0.6,
    points: [[-100, 40]],
    risk: [[0, 3]],
    wind_mph: [[10, 40]],
    rain_in_hr: [[0, 0.1]],
    snow_in_hr: [[0, 0]],
  }

  it('stores every hour of every metric on each point', () => {
    const [feature] = heatmapFeatures(heatmap).features
    expect(feature.geometry.coordinates).toEqual([-100, 40])
    expect(feature.properties).toMatchObject({
      risk0: 0,
      risk1: 0.75,
      wind0: 0.1,
      wind1: 0.625,
      rain1: 0.25,
      snow1: 0,
    })
  })

  it('names properties by metric and hour', () => {
    expect(weightProperty('wind', 12)).toBe('wind12')
  })
})
