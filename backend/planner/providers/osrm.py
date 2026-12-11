"""Keyless fallbacks so the app runs without a TomTom key: OSRM's public
demo server for routes and Photon for place search.

These are for local development and review. OSRM's demo uses a car profile
and ignores departure time and weight, so its travel times are optimistic
for a truck.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

from ..domain import LatLon, Place, Route
from ..exceptions import NoRouteFound, ProviderError
from ..geo import METERS_PER_MILE, cumulative_miles
from ..timing import timing_profile
from .http import get_json

_OSRM_URL = "https://router.project-osrm.org/route/v1/driving"
_PHOTON_URL = "https://photon.komoot.io/api/"
_MAX_ROUTES = 3


class OsrmRouting:
    def routes(
        self, origin: LatLon, destination: LatLon, departure: datetime, load_lb: float
    ) -> list[Route]:
        coordinates = f"{origin.lon},{origin.lat};{destination.lon},{destination.lat}"
        body = get_json(
            "routing",
            f"{_OSRM_URL}/{coordinates}",
            {
                "alternatives": _MAX_ROUTES,
                "overview": "full",
                "geometries": "geojson",
                "annotations": "duration",
            },
        )
        raw_routes = body.get("routes") or []
        if body.get("code") != "Ok" or not raw_routes:
            raise NoRouteFound("No route was found between those places.")
        try:
            return [_parse_route(raw) for raw in raw_routes[:_MAX_ROUTES]]
        except (KeyError, TypeError, ValueError) as error:
            raise ProviderError("The routing service returned an unexpected response.") from error


def _parse_route(raw: dict[str, Any]) -> Route:
    points = tuple(LatLon(lat, lon) for lon, lat in raw["geometry"]["coordinates"])
    distance_mi = raw["distance"] / METERS_PER_MILE
    duration_s = float(raw["duration"])
    # One duration per segment of the full geometry.
    segment_s = [
        float(seconds)
        for leg in raw.get("legs") or []
        for seconds in (leg.get("annotation") or {}).get("duration") or []
    ]
    marks: list[tuple[float, float]] = []
    if len(segment_s) == len(points) - 1:
        elapsed = 0.0
        marks.append((0.0, elapsed))
        for miles, seconds in zip(cumulative_miles(points)[1:], segment_s, strict=True):
            elapsed += seconds
            marks.append((miles, elapsed))
    return Route(
        points=points,
        distance_mi=distance_mi,
        duration_s=duration_s,
        timing=timing_profile(marks, distance_mi, duration_s),
    )


class PhotonGeocoding:
    def search(self, query: str, limit: int = 5) -> list[Place]:
        body = get_json("geocoding", _PHOTON_URL, {"q": query, "limit": limit, "lang": "en"})
        places = []
        for feature in body.get("features", []):
            properties = feature.get("properties") or {}
            coordinates = (feature.get("geometry") or {}).get("coordinates") or []
            parts = [properties.get(key) for key in ("name", "city", "state", "country")]
            label = ", ".join(dict.fromkeys(part for part in parts if part))
            if label and len(coordinates) == 2:
                places.append(Place(label=label, location=LatLon(coordinates[1], coordinates[0])))
        return places
