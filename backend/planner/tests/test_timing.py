from datetime import timedelta

import pytest

from planner.domain import Route, TimingPoint
from planner.providers import osrm, tomtom
from planner.sampling import elapsed_seconds, sample_stops
from planner.timing import timing_profile

from .factories import DEPARTURE, straight_route


def with_timing(route: Route, marks: list[tuple[float, float]]) -> Route:
    timing = tuple(TimingPoint(distance_mi=d, elapsed_s=s) for d, s in marks)
    return Route(route.points, route.distance_mi, route.duration_s, timing)


def test_elapsed_seconds_spreads_time_by_distance_without_a_profile() -> None:
    route = straight_route(miles=100, hours=2)
    assert elapsed_seconds(route, 25) == pytest.approx(1800)


def test_elapsed_seconds_follows_the_profile() -> None:
    # The first 20 miles take an hour (city), the remaining 80 take another.
    route = with_timing(straight_route(miles=100, hours=2), [(0, 0), (20, 3600), (100, 7200)])
    assert elapsed_seconds(route, 0) == 0
    assert elapsed_seconds(route, 10) == pytest.approx(1800)
    assert elapsed_seconds(route, 20) == pytest.approx(3600)
    assert elapsed_seconds(route, 60) == pytest.approx(5400)
    assert elapsed_seconds(route, 100) == pytest.approx(7200)
    assert elapsed_seconds(route, 150) == pytest.approx(7200)


def test_sample_stops_uses_the_profile_for_etas() -> None:
    route = with_timing(straight_route(miles=100, hours=2), [(0, 0), (20, 3600), (100, 7200)])
    stops = sample_stops(route, 50, DEPARTURE)
    assert [stop.distance_mi for stop in stops] == [0, 50, 100]
    assert stops[1].eta == DEPARTURE + timedelta(hours=1, minutes=22, seconds=30)
    assert stops[-1].eta == DEPARTURE + timedelta(hours=2)


def test_timing_profile_is_rescaled_to_the_route_totals() -> None:
    # Marks in metres and seconds that stop slightly short of the route totals.
    profile = timing_profile([(0, 0), (800, 50), (1600, 90)], distance_mi=1.0, duration_s=100)
    assert profile[0] == TimingPoint(0, 0)
    assert profile[1].distance_mi == pytest.approx(0.5)
    assert profile[1].elapsed_s == pytest.approx(100 * 50 / 90)
    assert profile[-1] == TimingPoint(1.0, 100)


def test_timing_profile_drops_marks_that_go_backwards() -> None:
    profile = timing_profile([(0, 0), (5, 10), (5, 12), (4, 15), (10, 20)], 10, 20)
    assert [(p.distance_mi, p.elapsed_s) for p in profile] == [(0, 0), (5, 10), (10, 20)]


@pytest.mark.parametrize("marks", [[], [(0, 0)], [(0, 0), (0, 5)], [(3, 7), (9, 7)]])
def test_timing_profile_is_empty_when_marks_cannot_describe_a_route(
    marks: list[tuple[float, float]],
) -> None:
    assert timing_profile(marks, 10, 20) == ()


def test_tomtom_route_carries_the_progress_profile() -> None:
    raw = {
        "summary": {"lengthInMeters": 16093.44, "travelTimeInSeconds": 900},
        "legs": [
            {
                "points": [
                    {"latitude": 40.0, "longitude": -100.0},
                    {"latitude": 40.07, "longitude": -100.0},
                    {"latitude": 40.145, "longitude": -100.0},
                ]
            }
        ],
        "progress": [
            {"pointIndex": 0, "travelTimeInSeconds": 0, "distanceInMeters": 0},
            {"pointIndex": 1, "travelTimeInSeconds": 600, "distanceInMeters": 8046.72},
            {"pointIndex": 2, "travelTimeInSeconds": 900, "distanceInMeters": 16093.44},
        ],
    }
    route = tomtom._parse_route(raw)
    assert route.distance_mi == pytest.approx(10)
    assert [(round(p.distance_mi, 3), p.elapsed_s) for p in route.timing] == [
        (0, 0),
        (5, 600),
        (10, 900),
    ]


def test_tomtom_route_without_progress_has_no_profile() -> None:
    raw = {
        "summary": {"lengthInMeters": 1609.344, "travelTimeInSeconds": 60},
        "legs": [
            {
                "points": [
                    {"latitude": 40, "longitude": -100},
                    {"latitude": 40.01, "longitude": -100},
                ]
            }
        ],
    }
    assert tomtom._parse_route(raw).timing == ()


def test_osrm_route_builds_a_profile_from_segment_durations() -> None:
    raw = {
        "distance": 3218.688,
        "duration": 300.0,
        "geometry": {"coordinates": [[-100.0, 40.0], [-100.0, 40.01], [-100.0, 40.03]]},
        "legs": [{"annotation": {"duration": [200.0, 100.0]}}],
    }
    route = osrm._parse_route(raw)
    assert len(route.timing) == 3
    assert route.timing[1].distance_mi == pytest.approx(2 / 3, rel=1e-3)
    assert route.timing[1].elapsed_s == pytest.approx(200)
    assert route.timing[-1].distance_mi == pytest.approx(2.0)
    assert route.timing[-1].elapsed_s == 300.0


def test_osrm_route_ignores_durations_that_do_not_match_the_geometry() -> None:
    raw = {
        "distance": 1609.344,
        "duration": 60.0,
        "geometry": {"coordinates": [[-100.0, 40.0], [-100.0, 40.01]]},
        "legs": [{"annotation": {"duration": [10.0, 20.0, 30.0]}}],
    }
    assert osrm._parse_route(raw).timing == ()
