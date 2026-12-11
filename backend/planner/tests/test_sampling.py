from datetime import timedelta

import pytest

from planner.domain import LatLon, Route
from planner.geo import haversine_mi, simplify
from planner.sampling import sample_stops, spans, stop_distances

from .factories import DEPARTURE, straight_route


@pytest.mark.parametrize(
    ("total_mi", "interval_mi", "expected"),
    [
        (100, 25, [0, 25, 50, 75, 100]),
        (100, 50, [0, 50, 100]),
        (60, 25, [0, 25, 50, 60]),
        (8, 10, [0, 8]),
        # A leftover under half a mile is folded into the destination.
        (50.3, 25, [0, 25, 50.3]),
    ],
)
def test_stop_distances(total_mi: float, interval_mi: float, expected: list[float]) -> None:
    assert stop_distances(total_mi, interval_mi) == expected


def test_stop_distances_rejects_a_non_positive_interval() -> None:
    with pytest.raises(ValueError, match="positive"):
        stop_distances(100, 0)


def test_spans_split_the_road_at_midpoints_and_cover_the_route() -> None:
    assert spans([0, 25, 50, 60]) == [12.5, 25, 17.5, 5]
    assert sum(spans([0, 25, 50, 60])) == 60


@pytest.mark.parametrize("interval_mi", [10, 25, 50])
def test_stops_are_spaced_along_the_route(interval_mi: int) -> None:
    route = straight_route(miles=100)
    stops = sample_stops(route, interval_mi, DEPARTURE)

    assert [stop.distance_mi for stop in stops] == stop_distances(100, interval_mi)
    assert stops[0].location == route.points[0]
    assert stops[-1].location == route.points[-1]
    for stop in stops:
        from_origin = haversine_mi(route.points[0], stop.location)
        assert from_origin == pytest.approx(stop.distance_mi, abs=0.1)
    assert sum(stop.span_mi for stop in stops) == pytest.approx(100)


def test_etas_spread_travel_time_by_distance() -> None:
    stops = sample_stops(straight_route(miles=100, hours=2), 25, DEPARTURE)
    assert [stop.eta - DEPARTURE for stop in stops] == [
        timedelta(minutes=minutes) for minutes in (0, 30, 60, 90, 120)
    ]


def test_distances_follow_the_provider_length_not_the_polyline_length() -> None:
    # The provider says 110 road miles for a polyline that measures 100.
    route = Route(straight_route(miles=100).points, distance_mi=110, duration_s=7200)
    stops = sample_stops(route, 50, DEPARTURE)
    assert [stop.distance_mi for stop in stops] == [0, 50, 100, 110]
    assert stops[-1].location == route.points[-1]
    assert stops[-1].eta == DEPARTURE + timedelta(hours=2)


def test_sample_stops_rejects_an_empty_route() -> None:
    with pytest.raises(ValueError, match="two points"):
        sample_stops(Route(points=(LatLon(0, 0),), distance_mi=0, duration_s=0), 25, DEPARTURE)


def test_simplify_drops_points_on_a_straight_line_and_keeps_corners() -> None:
    line = [LatLon(40 + i * 0.01, -100) for i in range(50)]
    corner = LatLon(40.49, -99.5)
    assert simplify(line, tolerance_mi=0.03) == [line[0], line[-1]]
    assert simplify([*line, corner], tolerance_mi=0.03) == [line[0], line[-1], corner]
