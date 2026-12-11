# StormLane

Weather-aware truck routing. Enter an origin, destination, departure time and load weight; StormLane compares up to three routes against the forecast for the hour the truck will reach each point, and recommends the safest one.

- **Live app:** https://stormlane-production.up.railway.app
- **Stack:** React + TypeScript (Vite, Tailwind, MapLibre GL, TanStack Query and Table, Radix UI, Recharts) and Django + Django REST Framework

## What it does

- Fetches three route options from a routing API.
- Places a checkpoint every 10, 25 or 50 miles and reads the forecast at each one for the truck's estimated arrival time there.
- Classifies each checkpoint as Low, Moderate, High, Severe or No Travel from wind, rain, snow and load weight.
- Ranks the routes and explains which criterion decided the recommendation.
- Suggests the next safer departure time when the best route is still Severe or No Travel.
- Draws every route on the map coloured by risk, with clickable checkpoints.
- Compares the routes side by side: each card shows the route as a strip coloured by risk in travel order.
- Shows the selected route in a detail panel: a sortable checkpoint table and a chart of wind, rain or snow along the route against the risk limits.
- Shows a weather heatmap over the trip corridor with a 0–48 hour slider. The slider can show combined risk, wind, rain or snow.
- Works on phones and tablets: the form collapses to a one-line trip summary, the route cards swipe sideways, and a switch moves between the map and the checkpoints.

## Run it locally

Requirements: Python 3.13 and Node 24.

```bash
# Backend (http://127.0.0.1:8000)
cd backend
python -m venv .venv
.venv/Scripts/activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env            # then add TOMTOM_API_KEY (optional, see below)
python manage.py runserver

# Frontend (http://localhost:5173), in a second terminal
cd frontend
npm install
npm run dev
```

The Vite dev server proxies `/api` to Django, so no frontend configuration is needed.

**API keys.** Weather (Open-Meteo) and map tiles (OpenFreeMap) need no key. Routing uses TomTom's truck profile when `TOMTOM_API_KEY` is set. Without a key the app still runs on keyless fallbacks (OSRM's public demo server and Photon), which use a car profile and often return fewer than three routes; the app says so when that happens.

## Deployment

Both halves run on Railway as two services built from this repo.

| Service | Root | How it runs | Variables |
|---|---|---|---|
| API | `backend/` | `backend/Procfile` starts gunicorn (one worker, eight threads, so the in-memory weather cache and rate limits are shared) | `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` (the frontend URL), `TOMTOM_API_KEY` |
| Frontend | `frontend/` | Railway builds with `npm run build` and serves `dist` as a static site | `VITE_API_URL` (the API URL, read at build time) |

## Checks

```bash
cd backend  && ruff check . && ruff format --check . && mypy . && pytest
cd frontend && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build
```

GitHub Actions runs the same commands on every push.

## Architecture

```
frontend/src
  api/          typed client for the two endpoints
  components/   AppHeader, TripForm, PlaceInput, RouteCard, RiskRibbon, RouteDetail,
                CheckpointTable, ConditionsChart, MapView, ForecastDock, Legend
  components/ui Button, Segmented, Tabs (styled Radix primitives)
  lib/          pure helpers: heatmap weights, route risk runs, formatting

backend/planner
  domain.py     frozen dataclasses and the RiskLevel enum
  risk.py       threshold tables, load rules, classification        (pure)
  sampling.py   checkpoints along a route and their ETAs            (pure)
  timing.py     a route's travel-time profile from provider data    (pure)
  ranking.py    miles per level, average risk, recommendation       (pure)
  corridor.py   the grid of points behind the heatmap               (pure)
  departure.py  search for a later, safer departure                 (pure)
  services.py   plan_trip(): ties the above to the providers
  providers/    RoutingProvider, GeocodingProvider, WeatherProvider and their implementations
  views.py      thin DRF views and one error shape for every failure
```

The planning logic has no Django, network or clock access, so it is tested directly. The providers sit behind small protocols; API tests swap in fakes and never touch the network.

### API

| Endpoint | Purpose |
|---|---|
| `GET /api/geocode?q=` | Place suggestions for the origin and destination boxes |
| `POST /api/plan` | Routes, checkpoints, summaries, recommendation, later-departure advice and heatmap grid |
| `GET /api/health` | Health check |

`POST /api/plan` body:

```json
{
  "origin": { "lat": 41.8781, "lon": -87.6298 },
  "destination": { "lat": 39.7392, "lon": -104.9903 },
  "departure": "2026-12-12T14:00:00Z",
  "load_lb": 42000,
  "interval_mi": 25
}
```

Errors always look like `{"error": {"code": "...", "message": "...", "fields": {...}}}`.

One request to `/api/plan` makes one routing call and one batched weather lookup covering every checkpoint and heatmap point. The weather lookup also fetches 48 extra hours, which the later-departure search reuses without another call. Weather responses are cached for 30 minutes, in memory by default or in Redis when `REDIS_URL` is set.

## Risk rules as implemented

| Condition | Low | Moderate | High | Severe | No Travel |
|---|---|---|---|---|---|
| Wind (mph) | < 25 | 25 to < 35 | 35 to < 45 | 45 to < 55 | ≥ 55 |
| Rain (in/hr) | < 0.10 | 0.10 to < 0.25 | 0.25 to < 0.50 | 0.50 to 1.00 | > 1.00 |
| Snow (in/hr) | < 0.5 | 0.5 to < 1.0 | 1.0 to < 2.0 | 2.0 to 3.0 | > 3.0 |

Load rules, applied to the wind level:

- Wind ≥ 55 mph: No Travel for any load.
- Wind 45 to < 55 mph and load > 30,000 lb: No Travel.
- Wind 35 to < 45 mph and load > 40,000 lb: Severe.

A checkpoint's level is the worst of its wind, rain and snow levels. The thresholds and rules are data tables in [backend/planner/risk.py](backend/planner/risk.py), and every boundary has a test in [backend/planner/tests/test_risk.py](backend/planner/tests/test_risk.py).

### Recommendation

Each checkpoint stands for the road halfway back to the previous checkpoint and halfway on to the next, which gives miles per risk level. Routes are then ordered by:

1. Fewest No Travel miles
2. Fewest Severe miles
3. Fewest High miles
4. Lowest distance-weighted average risk (compared to two decimals)
5. Shortest travel time

Criteria 2 to 5 are the brief's order. Criterion 1 is an addition: No Travel is worse than Severe, so a route with No Travel miles should not win on having few Severe miles. If every route has No Travel miles, the least affected one is still shown, with a "do not travel" warning.

### Later departure

When the recommended route still has Severe or No Travel conditions, the planner re-scores every route for each of the next 48 hourly departures, using forecasts it already holds. It suggests the earliest departure whose best route is High at worst. If there is none and travel is not advised, it settles for the earliest departure without No Travel miles. The app shows the suggestion with a button that plans the trip again for that time.

The search keeps each route's present travel times, so the suggestion is an estimate; planning for that time fetches fresh routes and confirms it.

## Assumptions

- **Shared band edges.** The brief's ranges share their edges (rain "0.10–0.25" and "0.25–0.50"). A value on an edge goes to the higher band, except where the brief uses a strict ">" for No Travel.
- **Wind is sustained wind** at 10 m. Gusts are shown at each checkpoint but not scored.
- **Rain** is rain plus showers. **Snow** is snowfall depth per hour.
- **ETAs follow the provider's travel-time profile.** TomTom and OSRM report how long the truck has been driving at points along the route, so slow stretches such as city exits push later checkpoints back. If a provider gives only a total, time is spread by distance. Rest stops and hours-of-service limits are not modelled.
- **Forecast hour.** Each checkpoint uses the forecast hour nearest its ETA.
- **Load weight is cargo weight.** The risk rules use it as given. For TomTom's road restrictions, 35,000 lb is added for the empty truck, capped at 80,000 lb gross.
- **Departure window.** Departures up to 12 days ahead are accepted, because the forecast covers 16 days and the trip and heatmap need room after departure.
- **Heatmap slider** counts hours from the departure hour. The dark dot on the selected route shows where the truck is at that hour.

## Trade-offs and what I would do next

- **Cache.** The cache is in memory by default, which suits one process. Setting `REDIS_URL` moves weather responses and rate-limit counters to Redis so several workers can share them. The hosted app does not need it and runs one worker without Redis.
- **Heatmap resolution.** The corridor grid is capped at 240 points, so cells widen as the trip gets longer (from 12 miles to about 30 to 35 miles on a 1,000-mile trip). The cap is there because Open-Meteo's free tier counts every location in a request against its quota. A paid weather plan or forecast radar tiles would allow finer detail.
- **Later-departure search.** It reuses today's routes and travel times and looks 48 hours ahead. A longer window, or re-routing for each candidate hour, would cost more provider calls.
- **Driver hours.** Rest stops and hours-of-service limits would shift ETAs on long trips and are the next thing I would model.
- **Free-tier limits.** Open-Meteo's free tier is for non-commercial use and is rate limited; the API is throttled per client to stay inside it.
