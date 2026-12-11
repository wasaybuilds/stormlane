"""Builders and fake providers shared by the tests."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime

from planner.domain import (
    Checkpoint,
    HourlyForecast,
    LatLon,
    RiskLevel,
    Route,
    Stop,
    WeatherSample,
)
from planner.risk import assess

DEPARTURE = datetime(2026, 1, 10, 8, 0, tzinfo=UTC)
CALM = WeatherSample(wind_mph=5, gust_mph=8, rain_in_hr=0, snow_in_hr=0)


def weather(wind: float = 0, rain: float = 0, snow: float = 0) -> WeatherSample:
    return WeatherSample(wind_mph=wind, gust_mph=wind, rain_in_hr=rain, snow_in_hr=snow)


def straight_route(miles: float = 100.0, hours: float = 2.0, lat: float = 40.0) -> Route:
    """A route running due north, so distance along it is easy to reason about."""
    miles_per_deg_lat = 69.0934
    points = tuple(LatLon(lat + i * (miles / miles_per_deg_lat) / 20, -100.0) for i in range(21))
    return Route(points=points, distance_mi=miles, duration_s=hours * 3600)


def checkpoint(level_weather: WeatherSample, span_mi: float, load_lb: float = 0) -> Checkpoint:
    stop = Stop(location=LatLon(40, -100), distance_mi=0, eta=DEPARTURE, span_mi=span_mi)
    return Checkpoint(stop=stop, weather=level_weather, risk=assess(level_weather, load_lb))


WEATHER_BY_LEVEL = {
    RiskLevel.LOW: weather(),
    RiskLevel.MODERATE: weather(wind=30),
    RiskLevel.HIGH: weather(wind=40),
    RiskLevel.SEVERE: weather(wind=50),
    RiskLevel.NO_TRAVEL: weather(wind=60),
}


class FakeRouting:
    def __init__(self, routes: Sequence[Route]) -> None:
        self._routes = list(routes)

    def routes(
        self, origin: LatLon, destination: LatLon, departure: datetime, load_lb: float
    ) -> list[Route]:
        return list(self._routes)


class FakeWeather:
    """Returns the same sample for every hour at every location."""

    def __init__(self, sample: WeatherSample = CALM, hours_available: int | None = None) -> None:
        self.sample = sample
        self.hours_available = hours_available
        self.calls: list[tuple[int, datetime, int]] = []

    def hourly(
        self, locations: Sequence[LatLon], start: datetime, hours: int
    ) -> list[HourlyForecast]:
        self.calls.append((len(locations), start, hours))
        length = hours if self.hours_available is None else self.hours_available
        return [HourlyForecast(start=start, samples=(self.sample,) * length) for _ in locations]


class ClearingWeather:
    """``storm`` everywhere for the first ``clears_after_h`` hours, then calm."""

    def __init__(self, storm: WeatherSample, clears_after_h: int) -> None:
        self.storm = storm
        self.clears_after_h = clears_after_h

    def hourly(
        self, locations: Sequence[LatLon], start: datetime, hours: int
    ) -> list[HourlyForecast]:
        samples = tuple(self.storm if hour < self.clears_after_h else CALM for hour in range(hours))
        return [HourlyForecast(start=start, samples=samples) for _ in locations]
