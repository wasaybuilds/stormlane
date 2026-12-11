"""TomTom routing (truck mode) and place search."""

from __future__ import annotations

from datetime import datetime
from urllib.parse import quote

from ..domain import LatLon, Place, Route
from ..exceptions import NoRouteFound, ProviderError
from ..geo import METERS_PER_MILE
from .http import get_json

_BASE_URL = "https://api.tomtom.com"
_KG_PER_LB = 0.45359237
# The risk rules use cargo weight; road restrictions depend on gross weight.
_EMPTY_TRUCK_LB = 35_000
_MAX_GROSS_LB = 80_000
_ALTERNATIVES = 2


class TomTomRouting:
    def __init__(self, api_key: str) -> None:
        self._api_key = api_key

    def routes(
        self, origin: LatLon, destination: LatLon, departure: datetime, load_lb: float
    ) -> list[Route]:
        gross_lb = min(_EMPTY_TRUCK_LB + load_lb, _MAX_GROSS_LB)
        locations = f"{origin.lat},{origin.lon}:{destination.lat},{destination.lon}"
        body = get_json(
            "routing",
            f"{_BASE_URL}/routing/1/calculateRoute/{locations}/json",
            {
                "key": self._api_key,
                "maxAlternatives": _ALTERNATIVES,
                "travelMode": "truck",
                "vehicleCommercial": "true",
                "vehicleWeight": round(gross_lb * _KG_PER_LB),
                "departAt": departure.isoformat(timespec="seconds"),
                "routeRepresentation": "polyline",
            },
        )
        raw_routes = body.get("routes") or []
        if not raw_routes:
            raise NoRouteFound("No truck route was found between those places.")
        try:
            return [_parse_route(raw) for raw in raw_routes]
        except (KeyError, TypeError) as error:
            raise ProviderError("The routing service returned an unexpected response.") from error


def _parse_route(raw: dict) -> Route:  # type: ignore[type-arg]
    points = tuple(
        LatLon(point["latitude"], point["longitude"])
        for leg in raw["legs"]
        for point in leg["points"]
    )
    summary = raw["summary"]
    return Route(
        points=points,
        distance_mi=summary["lengthInMeters"] / METERS_PER_MILE,
        duration_s=float(summary["travelTimeInSeconds"]),
    )


class TomTomGeocoding:
    def __init__(self, api_key: str) -> None:
        self._api_key = api_key

    def search(self, query: str, limit: int = 5) -> list[Place]:
        body = get_json(
            "geocoding",
            f"{_BASE_URL}/search/2/search/{quote(query, safe='')}.json",
            {"key": self._api_key, "typeahead": "true", "limit": limit},
        )
        places = []
        for result in body.get("results", []):
            position = result.get("position") or {}
            label = (result.get("address") or {}).get("freeformAddress")
            if label and "lat" in position and "lon" in position:
                places.append(Place(label=label, location=LatLon(position["lat"], position["lon"])))
        return places
