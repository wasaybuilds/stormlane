from datetime import timedelta

from planner.departure import checkpoints_at, later_departure
from planner.domain import DepartureAdvice, HourlyForecast, RiskLevel, Route, WeatherSample
from planner.sampling import sample_stops

from .factories import CALM, DEPARTURE, straight_route, weather

HOURS = 60


def forecast(first: WeatherSample, clears_after_h: int) -> HourlyForecast:
    samples = tuple(first if hour < clears_after_h else CALM for hour in range(HOURS))
    return HourlyForecast(start=DEPARTURE, samples=samples)


def advise(
    routes: list[Route], clears_after_h: list[int], storm: WeatherSample, load_lb: float = 0
) -> DepartureAdvice | None:
    stops_by_route = [sample_stops(route, 25, DEPARTURE) for route in routes]
    forecasts_by_route = [
        [forecast(storm, clears)] * len(stops)
        for stops, clears in zip(stops_by_route, clears_after_h, strict=True)
    ]
    worst = max(
        c.risk.level
        for stops, forecasts in zip(stops_by_route, forecasts_by_route, strict=True)
        for c in checkpoints_at(stops, forecasts, load_lb) or ()
    )
    return later_departure(
        departure=DEPARTURE,
        routes=routes,
        stops_by_route=stops_by_route,
        forecasts_by_route=forecasts_by_route,
        load_lb=load_lb,
        current_worst=worst,
    )


def test_no_advice_when_the_best_route_is_high_or_better() -> None:
    assert advise([straight_route()], [10], weather(wind=40)) is None


def test_advises_the_first_departure_after_the_storm_clears() -> None:
    # No Travel wind for the first 10 hours. Forecast hours are matched to the
    # nearest hour, so leaving 10 hours later is the first fully calm trip.
    advice = advise([straight_route(hours=2)], [10], weather(wind=60))
    assert advice == DepartureAdvice(
        departure=DEPARTURE + timedelta(hours=10),
        delay_h=10,
        route_index=0,
        worst_level=RiskLevel.LOW,
    )


def test_advice_names_the_route_that_clears_first() -> None:
    routes = [straight_route(hours=2), straight_route(miles=120, hours=2.5, lat=40.01)]
    advice = advise(routes, [30, 6], weather(wind=50))
    assert advice is not None
    assert (advice.delay_h, advice.route_index) == (6, 1)


def test_severe_is_accepted_only_when_travel_is_not_advised_and_nothing_better_exists() -> None:
    # No Travel for 5 hours, then Severe for the rest of the forecast.
    stops = sample_stops(straight_route(hours=2), 25, DEPARTURE)
    samples = tuple(weather(wind=60) if h < 5 else weather(wind=50) for h in range(HOURS))
    forecasts = [HourlyForecast(start=DEPARTURE, samples=samples)] * len(stops)
    advice = later_departure(
        departure=DEPARTURE,
        routes=[straight_route(hours=2)],
        stops_by_route=[stops],
        forecasts_by_route=[forecasts],
        load_lb=0,
        current_worst=RiskLevel.NO_TRAVEL,
    )
    assert advice is not None
    assert (advice.delay_h, advice.worst_level) == (5, RiskLevel.SEVERE)


def test_no_advice_when_the_storm_outlasts_the_search_window() -> None:
    assert advise([straight_route()], [HOURS], weather(wind=60)) is None


def test_search_stops_where_the_forecast_ends() -> None:
    stops = sample_stops(straight_route(hours=2), 25, DEPARTURE)
    short = HourlyForecast(start=DEPARTURE, samples=(weather(wind=60),) * 6)
    advice = later_departure(
        departure=DEPARTURE,
        routes=[straight_route(hours=2)],
        stops_by_route=[stops],
        forecasts_by_route=[[short] * len(stops)],
        load_lb=0,
        current_worst=RiskLevel.NO_TRAVEL,
    )
    assert advice is None


def test_load_rules_apply_to_later_departures() -> None:
    # 40 mph wind is High for a light load but Severe above 40,000 lb.
    assert advise([straight_route()], [8], weather(wind=40), load_lb=20_000) is None
    advice = advise([straight_route()], [8], weather(wind=40), load_lb=42_000)
    assert advice is not None
    assert advice.delay_h == 8
