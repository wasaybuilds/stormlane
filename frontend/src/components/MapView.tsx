import {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type ExpressionSpecification,
} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useRef, useState } from 'react'
import type { Place, TripPlan } from '../api/types'
import { heatmapFeatures, weightProperty, type Metric } from '../lib/heatmap'
import { RISK, routeLetter, routeName } from '../lib/risk'
import { pointAlong, progressAt, riskGradient } from '../lib/route'
import { checkpointPopup } from './checkpointPopup'

// MapLibre looks for its worker next to its own module, which a bundler moves.
// Point it at the worker file the bundler emits instead.
setWorkerUrl(workerUrl)

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
const INITIAL_VIEW = { center: [-97.5, 39.5] as [number, number], zoom: 3.4 }
const HEAT = 'heat'
const CHECKPOINTS = 'checkpoints'
const routeId = (index: number, part: 'casing' | 'line' | 'hit' | '' = '') =>
  part ? `route-${index}-${part}` : `route-${index}`

// The heatmap kernel is ~1.8 grid cells wide, so neighbouring points blend
// into a continuous field. This intensity makes a uniform field read as its
// own weight (the kernels of a regular grid sum to about 0.9 at that width).
const HEAT_RADIUS_CELLS = 1.8
const HEAT_INTENSITY = 1.1
const WORLD_PX_AT_ZOOM_0 = 512
const MAX_ZOOM = 10

// Same shapes as the form's origin and destination icons.
const ORIGIN_ICON =
  '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>'
const DESTINATION_ICON =
  '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>'

/** Weight 0.25 / 0.5 / 0.75 / 1 are the Moderate / High / Severe / No Travel edges. */
const HEAT_COLOR: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['heatmap-density'],
  0,
  'rgba(47,158,98,0)',
  0.04,
  'rgba(47,158,98,0)',
  0.15,
  'rgba(47,158,98,0.55)',
  0.25,
  RISK[1].color,
  0.5,
  RISK[2].color,
  0.75,
  RISK[3].color,
  1,
  RISK[4].color,
]

interface Props {
  plan: TripPlan | null
  origin: Place | null
  destination: Place | null
  selectedRoute: number
  selectedCheckpoint: number | null
  onSelectRoute: (index: number) => void
  onSelectCheckpoint: (route: number, index: number) => void
  onCloseCheckpoint: (index: number) => void
  hour: number
  metric: Metric
  heatmapVisible: boolean
}

export function MapView({
  plan,
  origin,
  destination,
  selectedRoute,
  selectedCheckpoint,
  onSelectRoute,
  onSelectCheckpoint,
  onCloseCheckpoint,
  hour,
  metric,
  heatmapVisible,
}: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const [ready, setReady] = useState(false)
  // Layers added for the current plan, so the next plan can remove them.
  const planLayers = useRef<{ layers: string[]; sources: string[] }>({ layers: [], sources: [] })
  // Map event handlers are registered once; they read the latest callbacks here.
  const handlers = useRef({ onSelectRoute, onSelectCheckpoint, onCloseCheckpoint })
  useEffect(() => {
    handlers.current = { onSelectRoute, onSelectCheckpoint, onCloseCheckpoint }
  })

  useEffect(() => {
    if (!container.current) return
    const map = new MapLibreMap({
      container: container.current,
      style: STYLE_URL,
      ...INITIAL_VIEW,
      maxZoom: MAX_ZOOM,
      attributionControl: { compact: true },
    })
    map.addControl(new NavigationControl({ showCompass: false }), 'top-left')
    map.on('load', () => setReady(true))
    mapRef.current = map
    // The map is hidden and resized by the layout around it (the phone view
    // switch, panels appearing), which the window resize event does not cover.
    const observer = new ResizeObserver(() => map.resize())
    observer.observe(container.current)
    return () => {
      observer.disconnect()
      map.remove()
      mapRef.current = null
      setReady(false)
    }
  }, [])

  // Draw the plan: heatmap, the routes and their checkpoints.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    for (const id of planLayers.current.layers) if (map.getLayer(id)) map.removeLayer(id)
    for (const id of planLayers.current.sources) if (map.getSource(id)) map.removeSource(id)
    planLayers.current = { layers: [], sources: [] }
    if (!plan) return
    const added = planLayers.current

    // Under the place labels, so town names stay readable through the colour.
    const firstLabel = map.getStyle().layers.find((layer) => layer.type === 'symbol')?.id
    const cellPx = (plan.heatmap.lon_step_deg / 360) * WORLD_PX_AT_ZOOM_0 * HEAT_RADIUS_CELLS
    map.addSource(HEAT, { type: 'geojson', data: heatmapFeatures(plan.heatmap) })
    map.addLayer(
      {
        id: HEAT,
        type: 'heatmap',
        source: HEAT,
        paint: {
          'heatmap-weight': ['get', weightProperty('risk', 0)],
          'heatmap-intensity': HEAT_INTENSITY,
          // Doubles with each zoom level, so the kernel stays the same size on the ground.
          'heatmap-radius': [
            'interpolate',
            ['exponential', 2],
            ['zoom'],
            0,
            cellPx,
            22,
            cellPx * 2 ** 22,
          ],
          'heatmap-color': HEAT_COLOR,
          'heatmap-opacity': 0.6,
        },
      },
      firstLabel,
    )
    added.sources.push(HEAT)
    added.layers.push(HEAT)

    const bounds = new LngLatBounds()
    for (const route of plan.routes) {
      const id = routeId(route.index)
      map.addSource(id, {
        type: 'geojson',
        lineMetrics: true, // required for line-gradient
        data: {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: route.geometry },
        },
      })
      const layout = { 'line-cap': 'round', 'line-join': 'round' } as const
      map.addLayer({
        id: routeId(route.index, 'casing'),
        type: 'line',
        source: id,
        layout,
        paint: { 'line-color': '#0e1524' },
      })
      map.addLayer({
        id: routeId(route.index, 'line'),
        type: 'line',
        source: id,
        layout,
        paint: {
          'line-gradient': riskGradient(
            route.checkpoints,
            route.summary.distance_mi,
          ) as ExpressionSpecification,
        },
      })
      // Wide invisible line, so a route is easy to click.
      map.addLayer({
        id: routeId(route.index, 'hit'),
        type: 'line',
        source: id,
        paint: { 'line-width': 18, 'line-opacity': 0 },
      })
      added.sources.push(id)
      added.layers.push(
        routeId(route.index, 'casing'),
        routeId(route.index, 'line'),
        routeId(route.index, 'hit'),
      )
      for (const point of route.geometry) bounds.extend(point)
    }

    map.addSource(CHECKPOINTS, {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: plan.routes.flatMap((route) =>
          route.checkpoints.map((checkpoint) => ({
            type: 'Feature' as const,
            geometry: { type: 'Point' as const, coordinates: [checkpoint.lon, checkpoint.lat] },
            properties: { route: route.index, index: checkpoint.index, level: checkpoint.level },
          })),
        ),
      },
    })
    map.addLayer({
      id: CHECKPOINTS,
      type: 'circle',
      source: CHECKPOINTS,
      paint: {
        'circle-color': [
          'match',
          ['get', 'level'],
          ...RISK.flatMap((r) => [r.level, r.color]),
          '#888',
        ] as unknown as ExpressionSpecification,
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 1.5,
      },
    })
    added.sources.push(CHECKPOINTS)
    added.layers.push(CHECKPOINTS)

    // The panels around the map appear with the plan; measure the new size
    // first so the routes are fitted to the space that is really there.
    map.resize()
    // Leave room for the legend above and the forecast control below, scaled
    // down on a short map so the routes still get most of the space.
    const { clientHeight, clientWidth } = map.getContainer()
    const side = Math.min(48, clientWidth * 0.08)
    map.fitBounds(bounds, {
      padding: {
        top: Math.min(64, clientHeight * 0.18),
        bottom: Math.min(150, clientHeight * 0.4),
        left: side,
        right: side,
      },
      duration: 800,
    })
  }, [plan, ready])

  // Click and hover behaviour. Layer ids are fixed, so this is set up once.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const pointer = () => (map.getCanvas().style.cursor = 'pointer')
    const reset = () => (map.getCanvas().style.cursor = '')
    const subscriptions: { unsubscribe: () => void }[] = []

    for (const index of [0, 1, 2]) {
      const hit = routeId(index, 'hit')
      subscriptions.push(
        map.on('click', hit, (event) => {
          // A click on a checkpoint also lands on the route under it; let the
          // checkpoint handler deal with that one.
          const onCheckpoint = map.queryRenderedFeatures(event.point, { layers: [CHECKPOINTS] })
          if (onCheckpoint.length === 0) handlers.current.onSelectRoute(index)
        }),
        map.on('mouseenter', hit, pointer),
        map.on('mouseleave', hit, reset),
      )
    }
    subscriptions.push(
      map.on('click', CHECKPOINTS, (event) => {
        const properties = event.features?.[0]?.properties
        if (properties) handlers.current.onSelectCheckpoint(properties.route, properties.index)
      }),
      map.on('mouseenter', CHECKPOINTS, pointer),
      map.on('mouseleave', CHECKPOINTS, reset),
    )
    return () => subscriptions.forEach((subscription) => subscription.unsubscribe())
  }, [ready])

  // Emphasise the selected route; the others stay visible but recede.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !plan) return
    for (const route of plan.routes) {
      const selected = route.index === selectedRoute
      map.setPaintProperty(routeId(route.index, 'casing'), 'line-width', selected ? 9 : 5)
      map.setPaintProperty(routeId(route.index, 'casing'), 'line-opacity', selected ? 0.9 : 0.25)
      map.setPaintProperty(routeId(route.index, 'line'), 'line-width', selected ? 6 : 3)
      map.setPaintProperty(routeId(route.index, 'line'), 'line-opacity', selected ? 1 : 0.6)
    }
    map.moveLayer(routeId(selectedRoute, 'casing'), CHECKPOINTS)
    map.moveLayer(routeId(selectedRoute, 'line'), CHECKPOINTS)
    const onSelected: ExpressionSpecification = ['==', ['get', 'route'], selectedRoute]
    map.setPaintProperty(CHECKPOINTS, 'circle-radius', ['case', onSelected, 5.5, 3])
    map.setPaintProperty(CHECKPOINTS, 'circle-opacity', ['case', onSelected, 1, 0.55])
    map.setPaintProperty(CHECKPOINTS, 'circle-stroke-opacity', ['case', onSelected, 1, 0.55])
    map.setLayoutProperty(CHECKPOINTS, 'circle-sort-key', ['case', onSelected, 1, 0])
  }, [plan, selectedRoute, ready])

  // The slider and metric toggle only change which property the layer reads.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !plan || !map.getLayer(HEAT)) return
    map.setPaintProperty(HEAT, 'heatmap-weight', ['get', weightProperty(metric, hour)])
    map.setLayoutProperty(HEAT, 'visibility', heatmapVisible ? 'visible' : 'none')
  }, [plan, hour, metric, heatmapVisible, ready])

  // Popup for the selected checkpoint.
  useEffect(() => {
    const map = mapRef.current
    const checkpoint =
      selectedCheckpoint === null
        ? null
        : plan?.routes[selectedRoute]?.checkpoints[selectedCheckpoint]
    if (!map || !ready || !checkpoint) return
    const position: [number, number] = [checkpoint.lon, checkpoint.lat]
    const popup = new Popup({ offset: 10, closeButton: false, maxWidth: '280px' })
      .setLngLat(position)
      .setDOMContent(checkpointPopup(checkpoint, routeName(selectedRoute)))
      .addTo(map)
    // Clicking elsewhere on the map closes the popup; clear the selection to match.
    const handleClose = () => handlers.current.onCloseCheckpoint(checkpoint.index)
    popup.on('close', handleClose)
    if (!map.getBounds().contains(position)) map.easeTo({ center: position, duration: 500 })
    return () => {
      popup.off('close', handleClose)
      popup.remove()
    }
  }, [plan, selectedRoute, selectedCheckpoint, ready])

  // Origin and destination pins.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const pin = (place: Place | null, icon: string, role: string) => {
      if (!place) return null
      const node = document.createElement('div')
      node.className = 'endpoint-marker'
      node.innerHTML = icon // a constant from this file, never user text
      node.title = `${role}: ${place.label}`
      return new Marker({ element: node }).setLngLat([place.lon, place.lat]).addTo(map)
    }
    const markers = [
      pin(origin, ORIGIN_ICON, 'Origin'),
      pin(destination, DESTINATION_ICON, 'Destination'),
    ]
    return () => markers.forEach((marker) => marker?.remove())
  }, [origin, destination, ready])

  // A lettered tag on each line, so a route can be told apart without clicking.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !plan) return
    const tags = plan.routes.map((route) => {
      const node = document.createElement('button')
      node.type = 'button'
      node.className = 'route-tag'
      node.textContent = routeLetter(route.index)
      node.setAttribute('aria-label', `Select ${routeName(route.index)}`)
      node.dataset.selected = String(route.index === selectedRoute)
      node.addEventListener('click', () => handlers.current.onSelectRoute(route.index))
      return new Marker({ element: node }).setLngLat(pointAlong(route.geometry, 0.5)).addTo(map)
    })
    return () => tags.forEach((tag) => tag.remove())
  }, [plan, selectedRoute, ready])

  // Where the truck is at the slider's hour, while it is still on the road.
  useEffect(() => {
    const map = mapRef.current
    const route = plan?.routes[selectedRoute]
    if (!map || !ready || !plan || !route) return
    const fraction = progressAt(
      route.checkpoints,
      new Date(plan.heatmap.start).getTime() + hour * 3_600_000,
    )
    if (fraction === null) return
    const node = document.createElement('div')
    node.className = 'truck-marker'
    node.title = `Truck position at +${hour} h`
    const marker = new Marker({ element: node })
      .setLngLat(pointAlong(route.geometry, fraction))
      .addTo(map)
    return () => {
      marker.remove()
    }
  }, [plan, selectedRoute, hour, ready])

  return (
    // MapLibre sets `position: relative` on its container, so sizing comes from this wrapper.
    <div className="absolute inset-0">
      <div ref={container} className="size-full" role="application" aria-label="Route map" />
    </div>
  )
}
