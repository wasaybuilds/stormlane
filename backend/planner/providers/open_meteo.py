"""Hourly forecasts from Open-Meteo, in mph and inches."""

from __future__ import annotations

from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any

from django.core.cache import cache

from ..domain import HourlyForecast, LatLon, WeatherSample
from ..exceptions import ForecastUnavailable, ProviderError
from .http import get_json

_URL = "https://api.open-meteo.com/v1/forecast"
_HOURLY = "wind_speed_10m,wind_gusts_10m,rain,showers,snowfall"
_LOCATIONS_PER_REQUEST = 100
_MAX_PARALLEL_REQUESTS = 4
_CACHE_SECONDS = 30 * 60
# Forecast grids are several miles wide, so nearby points share a lookup.
_COORDINATE_DECIMALS = 2


class OpenMeteoWeather:
    def hourly(
        self, locations: Sequence[LatLon], start: datetime, hours: int
    ) -> list[HourlyForecast]:
        start = start.astimezone(UTC).replace(minute=0, second=0, microsecond=0)
        keys = [_rounded(location) for location in locations]
        found: dict[tuple[float, float], HourlyForecast] = {}
        missing = []
        for key in dict.fromkeys(keys):
            cached = cache.get(_cache_key(key, start, hours))
            if cached is None:
                missing.append(key)
            else:
                found[key] = cached

        chunks = [
            missing[i : i + _LOCATIONS_PER_REQUEST]
            for i in range(0, len(missing), _LOCATIONS_PER_REQUEST)
        ]
        with ThreadPoolExecutor(max_workers=_MAX_PARALLEL_REQUESTS) as pool:
            for chunk, forecasts in zip(
                chunks, pool.map(lambda c: _fetch(c, start, hours), chunks), strict=True
            ):
                for key, forecast in zip(chunk, forecasts, strict=True):
                    found[key] = forecast
                    cache.set(_cache_key(key, start, hours), forecast, _CACHE_SECONDS)
        return [found[key] for key in keys]


def _rounded(location: LatLon) -> tuple[float, float]:
    return (round(location.lat, _COORDINATE_DECIMALS), round(location.lon, _COORDINATE_DECIMALS))


def _cache_key(key: tuple[float, float], start: datetime, hours: int) -> str:
    return f"weather:{key[0]}:{key[1]}:{start:%Y%m%d%H}:{hours}"


def _fetch(keys: list[tuple[float, float]], start: datetime, hours: int) -> list[HourlyForecast]:
    end = start + timedelta(hours=hours - 1)
    body = get_json(
        "weather",
        _URL,
        {
            "latitude": ",".join(str(lat) for lat, _ in keys),
            "longitude": ",".join(str(lon) for _, lon in keys),
            "hourly": _HOURLY,
            "wind_speed_unit": "mph",
            "precipitation_unit": "inch",
            "start_hour": f"{start:%Y-%m-%dT%H:%M}",
            "end_hour": f"{end:%Y-%m-%dT%H:%M}",
            "timezone": "GMT",
        },
    )
    # One location comes back as an object, several as a list.
    entries = body if isinstance(body, list) else [body]
    if len(entries) != len(keys):
        raise ProviderError("The weather service returned an unexpected response.")
    return [_parse(entry, start, hours) for entry in entries]


def _parse(entry: dict[str, Any], start: datetime, hours: int) -> HourlyForecast:
    try:
        hourly = entry["hourly"]
        columns = zip(
            hourly["wind_speed_10m"],
            hourly["wind_gusts_10m"],
            hourly["rain"],
            hourly["showers"],
            hourly["snowfall"],
            strict=True,
        )
        samples = tuple(
            WeatherSample(
                wind_mph=float(wind),
                gust_mph=float(gust),
                rain_in_hr=float(rain) + float(showers),
                snow_in_hr=float(snow),
            )
            for wind, gust, rain, showers, snow in columns
        )
    except (KeyError, ValueError) as error:
        raise ProviderError("The weather service returned an unexpected response.") from error
    except TypeError as error:
        # Open-Meteo sends null for hours past the end of its forecast.
        raise ForecastUnavailable(
            "The forecast does not reach that far ahead. Choose an earlier departure."
        ) from error
    if len(samples) != hours:
        raise ForecastUnavailable(
            "The forecast does not reach that far ahead. Choose an earlier departure."
        )
    return HourlyForecast(start=start, samples=samples)
