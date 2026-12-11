"""Look for a later departure at which the best route is less risky."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import replace
from datetime import datetime, timedelta

from . import ranking, risk
from .domain import (
    Checkpoint,
    DepartureAdvice,
    HourlyForecast,
    RiskLevel,
    Route,
    RouteSummary,
    Stop,
)

#: How far past the requested departure the search looks.
SEARCH_WINDOW_H = 48
#: Advice is offered when the best route is at least this risky.
_TRIGGER_LEVEL = RiskLevel.SEVERE


def checkpoints_at(
    stops: Sequence[Stop], forecasts: Sequence[HourlyForecast], load_lb: float, delay_h: int = 0
) -> tuple[Checkpoint, ...] | None:
    """Score ``stops`` for a departure ``delay_h`` hours later.

    Returns None when the forecast does not reach one of the shifted ETAs.
    """
    delay = timedelta(hours=delay_h)
    checkpoints = []
    for stop, forecast in zip(stops, forecasts, strict=True):
        shifted = replace(stop, eta=stop.eta + delay) if delay_h else stop
        sample = forecast.at(shifted.eta)
        if sample is None:
            return None
        checkpoints.append(
            Checkpoint(stop=shifted, weather=sample, risk=risk.assess(sample, load_lb))
        )
    return tuple(checkpoints)


def later_departure(
    *,
    departure: datetime,
    routes: Sequence[Route],
    stops_by_route: Sequence[Sequence[Stop]],
    forecasts_by_route: Sequence[Sequence[HourlyForecast]],
    load_lb: float,
    current_worst: RiskLevel,
    window_h: int = SEARCH_WINDOW_H,
) -> DepartureAdvice | None:
    """The earliest later departure whose best route is clearly safer.

    Only runs when the best route now has Severe or No Travel conditions. It
    first looks for a departure whose best route is High at worst; if there is
    none and travel is currently not advised, it settles for the earliest one
    without No Travel miles. Each route keeps its present travel times, so the
    result is an estimate until the trip is planned again for that time.
    """
    if current_worst < _TRIGGER_LEVEL:
        return None

    options = []
    for delay_h in range(1, window_h + 1):
        summaries = _summaries(routes, stops_by_route, forecasts_by_route, load_lb, delay_h)
        if summaries is None:
            break  # the forecast ends here
        best = ranking.recommend(summaries).route_index
        options.append((delay_h, best, summaries[best].worst_level))

    targets = [RiskLevel.HIGH]
    if current_worst == RiskLevel.NO_TRAVEL:
        targets.append(RiskLevel.SEVERE)
    for target in targets:
        for delay_h, route_index, worst_level in options:
            if worst_level <= target:
                return DepartureAdvice(
                    departure=departure + timedelta(hours=delay_h),
                    delay_h=delay_h,
                    route_index=route_index,
                    worst_level=worst_level,
                )
    return None


def _summaries(
    routes: Sequence[Route],
    stops_by_route: Sequence[Sequence[Stop]],
    forecasts_by_route: Sequence[Sequence[HourlyForecast]],
    load_lb: float,
    delay_h: int,
) -> list[RouteSummary] | None:
    summaries = []
    for route, stops, forecasts in zip(routes, stops_by_route, forecasts_by_route, strict=True):
        checkpoints = checkpoints_at(stops, forecasts, load_lb, delay_h)
        if checkpoints is None:
            return None
        summaries.append(ranking.summarise(route, checkpoints))
    return summaries
