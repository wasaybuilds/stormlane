"""Interfaces for the third-party services the planner depends on.

The planner only sees these protocols, so a provider can be replaced (or
faked in tests) without touching the planning code.
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import datetime
from typing import Protocol

from ..domain import HourlyForecast, LatLon, Place, Route


class RoutingProvider(Protocol):
    def routes(
        self, origin: LatLon, destination: LatLon, departure: datetime, load_lb: float
    ) -> list[Route]:
        """Up to three route options, the provider's preferred route first."""
        ...


class GeocodingProvider(Protocol):
    def search(self, query: str, limit: int = 5) -> list[Place]: ...


class WeatherProvider(Protocol):
    def hourly(
        self, locations: Sequence[LatLon], start: datetime, hours: int
    ) -> list[HourlyForecast]:
        """One forecast per location, each ``hours`` long from ``start`` (UTC hour)."""
        ...
