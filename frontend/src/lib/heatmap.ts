import type { FeatureCollection, Point } from 'geojson'
import type { Heatmap } from '../api/types'

export type Metric = 'risk' | 'wind' | 'rain' | 'snow'

export const METRICS: readonly { key: Metric; label: string }[] = [
  { key: 'risk', label: 'Risk' },
  { key: 'wind', label: 'Wind' },
  { key: 'rain', label: 'Rain' },
  { key: 'snow', label: 'Snow' },
]

/** Lower edge of Moderate, High, Severe and No Travel for each condition. */
const BAND_EDGES: Record<Exclude<Metric, 'risk'>, readonly number[]> = {
  wind: [25, 35, 45, 55],
  rain: [0.1, 0.25, 0.5, 1.0],
  snow: [0.5, 1.0, 2.0, 3.0],
}

/**
 * Map a reading onto 0..1 so that each risk band edge lands on 0.25, 0.5,
 * 0.75 and 1. One colour ramp then means the same thing for every metric.
 */
export function intensity(metric: Exclude<Metric, 'risk'>, value: number): number {
  const edges = BAND_EDGES[metric]
  let lower = 0
  for (let band = 0; band < edges.length; band++) {
    const upper = edges[band]
    if (value < upper) return (band + (value - lower) / (upper - lower)) / edges.length
    lower = upper
  }
  return 1
}

/** Property holding a point's intensity for one metric and hour, e.g. "wind12". */
export function weightProperty(metric: Metric, hour: number): string {
  return `${metric}${hour}`
}

const round = (value: number) => Math.round(value * 1000) / 1000

/**
 * Every hour of every metric goes into the features once. Moving the slider
 * then only changes which property the layer reads.
 */
export function heatmapFeatures(heatmap: Heatmap): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: heatmap.points.map((coordinates, i) => {
      const properties: Record<string, number> = {}
      for (let hour = 0; hour < heatmap.hours; hour++) {
        properties[weightProperty('risk', hour)] = heatmap.risk[i][hour] / 4
        properties[weightProperty('wind', hour)] = round(
          intensity('wind', heatmap.wind_mph[i][hour]),
        )
        properties[weightProperty('rain', hour)] = round(
          intensity('rain', heatmap.rain_in_hr[i][hour]),
        )
        properties[weightProperty('snow', hour)] = round(
          intensity('snow', heatmap.snow_in_hr[i][hour]),
        )
      }
      return { type: 'Feature', geometry: { type: 'Point', coordinates }, properties }
    }),
  }
}
