"""Turn planner results into the JSON shape the frontend consumes."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from .domain import Checkpoint, DepartureAdvice, Place, RiskLevel, RoutePlan
from .geo import simplify
from .services import Heatmap, TripPlan

# About 50 metres: invisible on the map, and cuts the polyline size several-fold.
_GEOMETRY_TOLERANCE_MI = 0.03
_LEVEL_KEYS = {
    RiskLevel.LOW: "low",
    RiskLevel.MODERATE: "moderate",
    RiskLevel.HIGH: "high",
    RiskLevel.SEVERE: "severe",
    RiskLevel.NO_TRAVEL: "no_travel",
}


def place_payload(place: Place) -> dict[str, Any]:
    return {"label": place.label, "lat": place.location.lat, "lon": place.location.lon}


def plan_payload(plan: TripPlan) -> dict[str, Any]:
    return {
        "departure": plan.departure.isoformat(),
        "load_lb": plan.load_lb,
        "interval_mi": plan.interval_mi,
        "notice": plan.notice,
        "recommendation": {
            "route_index": plan.recommendation.route_index,
            "reason": plan.recommendation.reason,
            "travel_advised": plan.recommendation.travel_advised,
        },
        "departure_advice": _advice_payload(plan.departure_advice),
        "routes": [_route_payload(i, route, plan) for i, route in enumerate(plan.routes)],
        "heatmap": _heatmap_payload(plan.heatmap),
    }


def _advice_payload(advice: DepartureAdvice | None) -> dict[str, Any] | None:
    if advice is None:
        return None
    return {
        "departure": advice.departure.isoformat(),
        "delay_h": advice.delay_h,
        "route_index": advice.route_index,
        "worst_level": int(advice.worst_level),
    }


def _route_payload(index: int, plan: RoutePlan, trip: TripPlan) -> dict[str, Any]:
    summary = plan.summary
    return {
        "index": index,
        "geometry": [
            [round(point.lon, 5), round(point.lat, 5)]
            for point in simplify(plan.route.points, _GEOMETRY_TOLERANCE_MI)
        ],
        "summary": {
            "distance_mi": round(summary.distance_mi, 1),
            "duration_s": round(summary.duration_s),
            "arrival": (trip.departure + timedelta(seconds=summary.duration_s)).isoformat(),
            "average_risk": round(summary.average_risk, 2),
            "worst_level": int(summary.worst_level),
            "miles_by_level": {
                _LEVEL_KEYS[level]: round(miles, 1)
                for level, miles in summary.miles_by_level.items()
            },
        },
        "checkpoints": [_checkpoint_payload(i, c) for i, c in enumerate(plan.checkpoints)],
    }


def _checkpoint_payload(index: int, checkpoint: Checkpoint) -> dict[str, Any]:
    stop, weather, risk = checkpoint.stop, checkpoint.weather, checkpoint.risk
    return {
        "index": index,
        "lat": round(stop.location.lat, 5),
        "lon": round(stop.location.lon, 5),
        "distance_mi": round(stop.distance_mi, 1),
        "eta": stop.eta.isoformat(),
        "wind_mph": round(weather.wind_mph, 1),
        "gust_mph": round(weather.gust_mph, 1),
        "rain_in_hr": round(weather.rain_in_hr, 3),
        "snow_in_hr": round(weather.snow_in_hr, 3),
        "level": int(risk.level),
        "wind_level": int(risk.wind_level),
        "rain_level": int(risk.rain_level),
        "snow_level": int(risk.snow_level),
        "drivers": list(risk.drivers),
        "load_rule": risk.load_rule,
    }


def _heatmap_payload(heatmap: Heatmap) -> dict[str, Any]:
    cells = heatmap.cells
    return {
        "start": heatmap.start.isoformat(),
        "hours": len(cells[0].samples) if cells else 0,
        "lat_step_deg": heatmap.grid.lat_step_deg,
        "lon_step_deg": heatmap.grid.lon_step_deg,
        "points": [[cell.location.lon, cell.location.lat] for cell in cells],
        # One row per point, one value per hour.
        "risk": [[int(level) for level in cell.levels] for cell in cells],
        "wind_mph": [[round(s.wind_mph, 1) for s in cell.samples] for cell in cells],
        "rain_in_hr": [[round(s.rain_in_hr, 3) for s in cell.samples] for cell in cells],
        "snow_in_hr": [[round(s.snow_in_hr, 3) for s in cell.samples] for cell in cells],
    }
