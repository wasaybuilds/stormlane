/** Shapes returned by the Django API. Keep in step with backend/planner/presenters.py. */

/** 0 Low, 1 Moderate, 2 High, 3 Severe, 4 No Travel. */
export type RiskLevel = 0 | 1 | 2 | 3 | 4

export type Condition = 'wind' | 'rain' | 'snow'
export type LevelKey = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel'
export type IntervalMi = 10 | 25 | 50

export interface Place {
  label: string
  lat: number
  lon: number
}

export interface Checkpoint {
  index: number
  lat: number
  lon: number
  distance_mi: number
  eta: string
  wind_mph: number
  gust_mph: number
  rain_in_hr: number
  snow_in_hr: number
  level: RiskLevel
  wind_level: RiskLevel
  rain_level: RiskLevel
  snow_level: RiskLevel
  drivers: Condition[]
  load_rule: string | null
}

export interface RouteSummary {
  distance_mi: number
  duration_s: number
  arrival: string
  average_risk: number
  worst_level: RiskLevel
  miles_by_level: Record<LevelKey, number>
}

export interface RoutePlan {
  index: number
  /** [longitude, latitude] pairs. */
  geometry: [number, number][]
  summary: RouteSummary
  checkpoints: Checkpoint[]
}

export interface Heatmap {
  start: string
  hours: number
  lat_step_deg: number
  lon_step_deg: number
  points: [number, number][]
  /** One row per point, one value per hour. */
  risk: RiskLevel[][]
  wind_mph: number[][]
  rain_in_hr: number[][]
  snow_in_hr: number[][]
}

/** A later departure at which the best route is less risky. */
export interface DepartureAdvice {
  departure: string
  delay_h: number
  route_index: number
  worst_level: RiskLevel
}

export interface TripPlan {
  departure: string
  load_lb: number
  interval_mi: IntervalMi
  notice: string | null
  recommendation: { route_index: number; reason: string; travel_advised: boolean }
  departure_advice: DepartureAdvice | null
  routes: RoutePlan[]
  heatmap: Heatmap
}

export interface PlanRequest {
  origin: { lat: number; lon: number }
  destination: { lat: number; lon: number }
  departure: string
  load_lb: number
  interval_mi: IntervalMi
}
