"""Provider selection. TomTom is used when a key is configured."""

from __future__ import annotations

from django.conf import settings

from .base import GeocodingProvider, RoutingProvider, WeatherProvider
from .open_meteo import OpenMeteoWeather
from .osrm import OsrmRouting, PhotonGeocoding
from .tomtom import TomTomGeocoding, TomTomRouting

__all__ = [
    "GeocodingProvider",
    "RoutingProvider",
    "WeatherProvider",
    "geocoding_provider",
    "routing_provider",
    "weather_provider",
]


def routing_provider() -> RoutingProvider:
    if settings.TOMTOM_API_KEY:
        return TomTomRouting(settings.TOMTOM_API_KEY)
    return OsrmRouting()


def geocoding_provider() -> GeocodingProvider:
    if settings.TOMTOM_API_KEY:
        return TomTomGeocoding(settings.TOMTOM_API_KEY)
    return PhotonGeocoding()


def weather_provider() -> WeatherProvider:
    return OpenMeteoWeather()
