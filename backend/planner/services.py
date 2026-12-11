"""Plan a trip: fetch routes and weather, then score and rank the routes."""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import UTC, datetime

from . import departure as departures
from . import ranking, risk
from .corridor import CorridorGrid, corridor_grid
from .domain import (
    DepartureAdvice,
    HourlyForecast,
    LatLon,
    Recommendation,
    RiskLevel,
    RoutePlan,
    WeatherSample,
)
from .exceptions import ForecastUnavailable
from .providers.base import RoutingProvider, WeatherProvider
from .sampling import sample_stops

ROUTES_WANTED = 3
#: Hours the heatmap slider covers: 0 to 48 inclusive.
HEATMAP_HOURS = 49


@dataclass(frozen=True, slots=True)
class HeatCell:
    location: LatLon
    samples: tuple[WeatherSample, ...]
    levels: tuple[RiskLevel, ...]


@dataclass(frozen=True, slots=True)
class Heatmap:
    start: datetime
    grid: CorridorGrid
    cells: tuple[HeatCell, ...]


@dataclass(frozen=True, slots=True)
class TripPlan:
    departure: datetime
    load_lb: float
    interval_mi: int
    routes: tuple[RoutePlan, ...]
    recommendation: Recommendation
    heatmap: Heatmap
    notice: str | None
    #: A later, safer departure, when the best route is Severe or worse.
    departure_advice: DepartureAdvice | None


def plan_trip(
    *,
    origin: LatLon,
    destination: LatLon,
    departure: datetime,
    load_lb: float,
    interval_mi: int,
    routing: RoutingProvider,
    weather: WeatherProvider,
) -> TripPlan:
    routes = routing.routes(origin, destination, departure, load_lb)[:ROUTES_WANTED]
    stops_by_route = [sample_stops(route, interval_mi, departure) for route in routes]
    grid = corridor_grid(routes)

    # One weather request covers every checkpoint and the heatmap grid.
    start = departure.astimezone(UTC).replace(minute=0, second=0, microsecond=0)
    longest_trip_h = max(route.duration_s for route in routes) / 3600
    hours = max(HEATMAP_HOURS, math.ceil(longest_trip_h) + 2)
    stop_locations = [stop.location for stops in stops_by_route for stop in stops]
    locations = [*stop_locations, *grid.points]
    try:
        # The extra hours let the planner test later departures.
        forecasts = weather.hourly(locations, start, hours + departures.SEARCH_WINDOW_H)
    except ForecastUnavailable:
        forecasts = weather.hourly(locations, start, hours)
    grid_forecasts = forecasts[len(stop_locations) :]
    forecasts_by_route = []
    offset = 0
    for stops in stops_by_route:
        forecasts_by_route.append(forecasts[offset : offset + len(stops)])
        offset += len(stops)

    plans = []
    for route, stops, stop_forecasts in zip(
        routes, stops_by_route, forecasts_by_route, strict=True
    ):
        checkpoints = departures.checkpoints_at(stops, stop_forecasts, load_lb)
        if checkpoints is None:
            raise ForecastUnavailable(
                "The forecast does not cover the whole trip. Choose an earlier departure."
            )
        plans.append(
            RoutePlan(
                route=route,
                checkpoints=checkpoints,
                summary=ranking.summarise(route, checkpoints),
            )
        )
    recommendation = ranking.recommend([plan.summary for plan in plans])

    notice = None
    if len(plans) < ROUTES_WANTED:
        found = "one route" if len(plans) == 1 else f"{len(plans)} routes"
        notice = f"The routing service found only {found} for this trip."

    return TripPlan(
        departure=departure,
        load_lb=load_lb,
        interval_mi=interval_mi,
        routes=tuple(plans),
        recommendation=recommendation,
        heatmap=Heatmap(
            start=start,
            grid=grid,
            cells=tuple(
                _heat_cell(location, forecast, load_lb)
                for location, forecast in zip(grid.points, grid_forecasts, strict=True)
            ),
        ),
        notice=notice,
        departure_advice=departures.later_departure(
            departure=departure,
            routes=routes,
            stops_by_route=stops_by_route,
            forecasts_by_route=forecasts_by_route,
            load_lb=load_lb,
            current_worst=plans[recommendation.route_index].summary.worst_level,
        ),
    )


def _heat_cell(location: LatLon, forecast: HourlyForecast, load_lb: float) -> HeatCell:
    samples = forecast.samples[:HEATMAP_HOURS]
    return HeatCell(
        location=location,
        samples=samples,
        levels=tuple(risk.assess(sample, load_lb).level for sample in samples),
    )
