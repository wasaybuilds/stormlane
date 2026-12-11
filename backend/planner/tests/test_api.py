from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from planner import providers
from planner.domain import LatLon, Place, Route
from planner.exceptions import NoRouteFound, ProviderError
from planner.services import HEATMAP_HOURS

from .factories import ClearingWeather, FakeRouting, FakeWeather, straight_route, weather


@pytest.fixture(autouse=True)
def _clear_cache() -> None:
    cache.clear()  # throttle counters live in the cache


@pytest.fixture
def client() -> APIClient:
    return APIClient()


def use_providers(
    monkeypatch: pytest.MonkeyPatch, routes: list[Route], fake_weather: FakeWeather | None = None
) -> FakeWeather:
    fake_weather = fake_weather or FakeWeather()
    monkeypatch.setattr(providers, "routing_provider", lambda: FakeRouting(routes))
    monkeypatch.setattr(providers, "weather_provider", lambda: fake_weather)
    return fake_weather


def plan_body(**overrides: Any) -> dict[str, Any]:
    body = {
        "origin": {"lat": 40.0, "lon": -100.0},
        "destination": {"lat": 41.45, "lon": -100.0},
        "departure": (datetime.now(UTC) + timedelta(hours=2)).isoformat(),
        "load_lb": 42_000,
        "interval_mi": 25,
    }
    return {**body, **overrides}


def three_routes() -> list[Route]:
    return [
        straight_route(miles=100, hours=2.0),
        straight_route(miles=110, hours=2.4, lat=40.01),
        straight_route(miles=125, hours=2.9, lat=40.02),
    ]


def test_plan_returns_routes_checkpoints_recommendation_and_heatmap(
    client: APIClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    fake_weather = use_providers(monkeypatch, three_routes())

    response = client.post("/api/plan", plan_body(), format="json")

    assert response.status_code == 200
    data = response.json()
    assert len(data["routes"]) == 3
    assert data["notice"] is None

    first = data["routes"][0]
    assert [c["distance_mi"] for c in first["checkpoints"]] == [0, 25, 50, 75, 100]
    assert first["summary"]["distance_mi"] == 100
    assert first["summary"]["miles_by_level"]["low"] == 100
    assert first["geometry"][0] == [-100.0, 40.0]

    # Calm weather everywhere, so the shortest trip wins on travel time.
    assert data["recommendation"] == {
        "route_index": 0,
        "reason": "Chosen for the shortest travel time",
        "travel_advised": True,
    }

    heatmap = data["heatmap"]
    assert heatmap["hours"] == HEATMAP_HOURS
    assert len(heatmap["points"]) == len(heatmap["risk"]) == len(heatmap["wind_mph"])
    assert all(len(row) == HEATMAP_HOURS for row in heatmap["risk"])
    # Every checkpoint and grid point is fetched in a single weather call.
    assert len(fake_weather.calls) == 1


def test_plan_applies_the_load_rules(client: APIClient, monkeypatch: pytest.MonkeyPatch) -> None:
    use_providers(monkeypatch, three_routes(), FakeWeather(weather(wind=40)))

    light = client.post("/api/plan", plan_body(load_lb=20_000), format="json").json()
    heavy = client.post("/api/plan", plan_body(load_lb=45_000), format="json").json()

    assert light["routes"][0]["checkpoints"][0]["level"] == 2  # High
    assert heavy["routes"][0]["checkpoints"][0]["level"] == 3  # Severe
    assert heavy["routes"][0]["checkpoints"][0]["load_rule"] is not None
    assert heavy["routes"][0]["summary"]["miles_by_level"]["severe"] == 100
    assert heavy["heatmap"]["risk"][0][0] == 3


def test_plan_flags_no_travel(client: APIClient, monkeypatch: pytest.MonkeyPatch) -> None:
    use_providers(monkeypatch, three_routes(), FakeWeather(weather(wind=60)))
    data = client.post("/api/plan", plan_body(), format="json").json()
    assert data["recommendation"]["travel_advised"] is False


def test_plan_suggests_a_later_departure_when_the_storm_clears(
    client: APIClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(providers, "routing_provider", lambda: FakeRouting(three_routes()))
    monkeypatch.setattr(
        providers, "weather_provider", lambda: ClearingWeather(weather(wind=60), clears_after_h=9)
    )
    body = plan_body()
    data = client.post("/api/plan", body, format="json").json()

    assert data["recommendation"]["travel_advised"] is False
    advice = data["departure_advice"]
    assert advice["worst_level"] == 0
    assert 1 <= advice["delay_h"] <= 10
    departure = datetime.fromisoformat(body["departure"])
    assert datetime.fromisoformat(advice["departure"]) == departure + timedelta(
        hours=advice["delay_h"]
    )


def test_plan_has_no_departure_advice_in_calm_weather(
    client: APIClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    use_providers(monkeypatch, three_routes())
    data = client.post("/api/plan", plan_body(), format="json").json()
    assert data["departure_advice"] is None


def test_plan_reports_when_fewer_than_three_routes_exist(
    client: APIClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    use_providers(monkeypatch, three_routes()[:2])
    data = client.post("/api/plan", plan_body(), format="json").json()
    assert len(data["routes"]) == 2
    assert "only 2 routes" in data["notice"]


def test_plan_fails_cleanly_when_the_forecast_is_too_short(
    client: APIClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    use_providers(monkeypatch, three_routes(), FakeWeather(hours_available=1))
    response = client.post("/api/plan", plan_body(), format="json")
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "forecast_unavailable"


@pytest.mark.parametrize(
    ("overrides", "field"),
    [
        ({"interval_mi": 15}, "interval_mi"),
        ({"load_lb": -1}, "load_lb"),
        ({"origin": {"lat": 95, "lon": 0}}, "origin"),
        ({"departure": "2020-01-01T00:00:00Z"}, "departure"),
        ({"departure": (datetime.now(UTC) + timedelta(days=30)).isoformat()}, "departure"),
        ({"destination": {"lat": 40.0, "lon": -100.0}}, "non_field_errors"),
    ],
)
def test_plan_rejects_invalid_input(
    client: APIClient, monkeypatch: pytest.MonkeyPatch, overrides: dict[str, Any], field: str
) -> None:
    use_providers(monkeypatch, three_routes())
    response = client.post("/api/plan", plan_body(**overrides), format="json")
    assert response.status_code == 400
    error = response.json()["error"]
    assert error["code"] == "invalid_request"
    assert field in error["fields"]


@pytest.mark.parametrize(
    ("raised", "status", "code"),
    [
        (NoRouteFound("No route."), 422, "no_route_found"),
        (ProviderError("Routing is down."), 502, "provider_unavailable"),
    ],
)
def test_plan_maps_planner_errors_to_responses(
    client: APIClient,
    monkeypatch: pytest.MonkeyPatch,
    raised: Exception,
    status: int,
    code: str,
) -> None:
    class FailingRouting:
        def routes(self, *args: Any) -> list[Route]:
            raise raised

    monkeypatch.setattr(providers, "routing_provider", FailingRouting)
    response = client.post("/api/plan", plan_body(), format="json")
    assert response.status_code == status
    assert response.json()["error"]["code"] == code


def test_geocode_returns_places(client: APIClient, monkeypatch: pytest.MonkeyPatch) -> None:
    class FakeGeocoding:
        def search(self, query: str, limit: int = 5) -> list[Place]:
            return [Place(label=f"{query}, IL", location=LatLon(41.88, -87.63))]

    monkeypatch.setattr(providers, "geocoding_provider", FakeGeocoding)
    response = client.get("/api/geocode", {"q": "Chicago"})
    assert response.status_code == 200
    assert response.json() == {"results": [{"label": "Chicago, IL", "lat": 41.88, "lon": -87.63}]}


def test_geocode_requires_a_query(client: APIClient) -> None:
    response = client.get("/api/geocode", {"q": "a"})
    assert response.status_code == 400
    assert "q" in response.json()["error"]["fields"]


def test_health(client: APIClient) -> None:
    assert client.get("/api/health").json() == {"status": "ok"}
