"""Domain objects shared by the planner. No Django, network or clock access."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import IntEnum


class RiskLevel(IntEnum):
    """Weather risk, ordered so that a higher value is always worse."""

    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def label(self) -> str:
        return _LABELS[self]


_LABELS = {
    RiskLevel.LOW: "Low",
    RiskLevel.MODERATE: "Moderate",
    RiskLevel.HIGH: "High",
    RiskLevel.SEVERE: "Severe",
    RiskLevel.NO_TRAVEL: "No Travel",
}


@dataclass(frozen=True, slots=True)
class LatLon:
    lat: float
    lon: float


@dataclass(frozen=True, slots=True)
class Place:
    """A geocoding result."""

    label: str
    location: LatLon


@dataclass(frozen=True, slots=True)
class TimingPoint:
    """How long the truck has been driving when it reaches a distance."""

    distance_mi: float
    elapsed_s: float


@dataclass(frozen=True, slots=True)
class Route:
    """One route option as returned by a routing provider."""

    points: tuple[LatLon, ...]
    distance_mi: float
    duration_s: float
    #: The provider's travel-time profile along the route, in distance order.
    #: Empty when the provider gives only a total.
    timing: tuple[TimingPoint, ...] = ()


@dataclass(frozen=True, slots=True)
class WeatherSample:
    """Weather for one place and one hour, in the units the risk rules use."""

    wind_mph: float
    gust_mph: float
    rain_in_hr: float
    snow_in_hr: float


@dataclass(frozen=True, slots=True)
class HourlyForecast:
    """Consecutive hourly samples for one place, starting at ``start`` (UTC)."""

    start: datetime
    samples: tuple[WeatherSample, ...]

    def at(self, when: datetime) -> WeatherSample | None:
        """Return the sample for the hour nearest ``when``, or None if out of range."""
        index = round((when - self.start) / timedelta(hours=1))
        if 0 <= index < len(self.samples):
            return self.samples[index]
        return None


@dataclass(frozen=True, slots=True)
class RiskAssessment:
    """The risk at one checkpoint and how it was reached."""

    level: RiskLevel
    wind_level: RiskLevel
    rain_level: RiskLevel
    snow_level: RiskLevel
    #: Conditions responsible for ``level``: any of "wind", "rain", "snow".
    drivers: tuple[str, ...]
    #: Description of the load rule that raised the wind level, if one did.
    load_rule: str | None


@dataclass(frozen=True, slots=True)
class Stop:
    """A sampling position along a route, before weather is attached."""

    location: LatLon
    distance_mi: float
    eta: datetime
    #: Miles of road this stop represents when totalling miles per risk level.
    span_mi: float


@dataclass(frozen=True, slots=True)
class Checkpoint:
    stop: Stop
    weather: WeatherSample
    risk: RiskAssessment


@dataclass(frozen=True, slots=True)
class RouteSummary:
    distance_mi: float
    duration_s: float
    miles_by_level: dict[RiskLevel, float]
    average_risk: float
    worst_level: RiskLevel


@dataclass(frozen=True, slots=True)
class RoutePlan:
    route: Route
    checkpoints: tuple[Checkpoint, ...]
    summary: RouteSummary


@dataclass(frozen=True, slots=True)
class Recommendation:
    route_index: int
    reason: str
    #: False when even the best route has No Travel miles.
    travel_advised: bool


@dataclass(frozen=True, slots=True)
class DepartureAdvice:
    """A later departure at which the best route is less risky."""

    departure: datetime
    delay_h: int
    route_index: int
    worst_level: RiskLevel
