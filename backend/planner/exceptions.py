"""Errors the planner raises on purpose. Each maps to one HTTP response."""

from __future__ import annotations


class PlannerError(Exception):
    code = "planner_error"
    status_code = 500

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class ProviderError(PlannerError):
    """A third-party API failed or returned something unusable."""

    code = "provider_unavailable"
    status_code = 502


class ProviderRateLimited(ProviderError):
    code = "provider_rate_limited"
    status_code = 503


class NoRouteFound(PlannerError):
    code = "no_route_found"
    status_code = 422


class ForecastUnavailable(PlannerError):
    """The trip runs past the hours the forecast covers."""

    code = "forecast_unavailable"
    status_code = 422
