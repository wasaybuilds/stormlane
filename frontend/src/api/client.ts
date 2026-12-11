import type { Place, PlanRequest, TripPlan } from './types'

const BASE_URL: string = import.meta.env.VITE_API_URL ?? ''

interface ErrorBody {
  error?: { code?: string; message?: string; fields?: Record<string, unknown> }
}

export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(message: string, code: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

/** First validation message from the API's `fields`, which may be nested. */
function firstFieldMessage(fields: unknown): string | null {
  if (typeof fields === 'string') return fields
  if (Array.isArray(fields)) return fields.map(firstFieldMessage).find(Boolean) ?? null
  if (fields && typeof fields === 'object') {
    return Object.values(fields).map(firstFieldMessage).find(Boolean) ?? null
  }
  return null
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}`, init)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError('Could not reach the server. Check your connection.', 'network', 0)
  }
  if (response.ok) return (await response.json()) as T

  const body = (await response.json().catch(() => ({}))) as ErrorBody
  const message =
    firstFieldMessage(body.error?.fields) ?? body.error?.message ?? 'Something went wrong.'
  throw new ApiError(message, body.error?.code ?? 'unknown', response.status)
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const data = await request<{ results: Place[] }>(`/api/geocode?q=${encodeURIComponent(query)}`, {
    signal,
  })
  return data.results
}

export function planTrip(body: PlanRequest, signal?: AbortSignal): Promise<TripPlan> {
  return request<TripPlan>('/api/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
}
