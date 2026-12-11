"""Place checkpoints along a route and estimate when the truck reaches each."""

from __future__ import annotations

from bisect import bisect_left
from datetime import datetime, timedelta

from .domain import LatLon, Route, Stop, TimingPoint
from .geo import cumulative_miles, interpolate

ALLOWED_INTERVALS_MI = (10, 25, 50)
# A final stretch shorter than this is merged into the destination stop.
_MIN_TAIL_MI = 0.5


def stop_distances(total_mi: float, interval_mi: float) -> list[float]:
    """Distances of the stops: origin, every ``interval_mi``, and destination."""
    if interval_mi <= 0:
        raise ValueError("interval_mi must be positive")
    distances = [0.0]
    next_mi = float(interval_mi)
    while next_mi < total_mi - _MIN_TAIL_MI:
        distances.append(next_mi)
        next_mi += interval_mi
    if total_mi > 0:
        distances.append(total_mi)
    return distances


def spans(distances: list[float]) -> list[float]:
    """Miles of road each stop stands for.

    A stop covers the road halfway back to the previous stop and halfway on to
    the next, so the spans add up to the route length.
    """
    result = []
    for i, distance in enumerate(distances):
        start = (distances[i - 1] + distance) / 2 if i > 0 else distance
        end = (distance + distances[i + 1]) / 2 if i < len(distances) - 1 else distance
        result.append(end - start)
    return result


def sample_stops(route: Route, interval_mi: float, departure: datetime) -> tuple[Stop, ...]:
    """Stops every ``interval_mi`` along ``route`` with their ETAs.

    ETAs follow the provider's travel-time profile when the route has one, so
    slow stretches push later stops back. See ``elapsed_seconds``.
    """
    if len(route.points) < 2 or route.distance_mi <= 0:
        raise ValueError("route needs at least two points and a positive length")

    line_miles = cumulative_miles(route.points)
    # The provider's road distance and the length of its polyline differ
    # slightly; work in provider miles so the figures match the route summary.
    scale = line_miles[-1] / route.distance_mi
    distances = stop_distances(route.distance_mi, interval_mi)

    stops = []
    for distance, span in zip(distances, spans(distances), strict=True):
        stops.append(
            Stop(
                location=_point_at(route.points, line_miles, distance * scale),
                distance_mi=distance,
                eta=departure + timedelta(seconds=elapsed_seconds(route, distance)),
                span_mi=span,
            )
        )
    return tuple(stops)


def elapsed_seconds(route: Route, distance_mi: float) -> float:
    """Driving time from the origin to ``distance_mi`` along ``route``.

    Interpolates the provider's travel-time profile. Without one, the total
    travel time is spread over the route in proportion to distance.
    """
    timing = route.timing
    if len(timing) < 2 or route.distance_mi <= 0:
        return route.duration_s * distance_mi / route.distance_mi
    if distance_mi <= timing[0].distance_mi:
        return timing[0].elapsed_s
    if distance_mi >= timing[-1].distance_mi:
        return timing[-1].elapsed_s
    i = bisect_left(timing, distance_mi, key=_timing_distance)
    before, after = timing[i - 1], timing[i]
    leg = after.distance_mi - before.distance_mi
    fraction = (distance_mi - before.distance_mi) / leg if leg > 0 else 0.0
    return before.elapsed_s + (after.elapsed_s - before.elapsed_s) * fraction


def _timing_distance(point: TimingPoint) -> float:
    return point.distance_mi


def _point_at(points: tuple[LatLon, ...], line_miles: list[float], target_mi: float) -> LatLon:
    if target_mi <= 0:
        return points[0]
    if target_mi >= line_miles[-1]:
        return points[-1]
    i = bisect_left(line_miles, target_mi)
    leg = line_miles[i] - line_miles[i - 1]
    fraction = (target_mi - line_miles[i - 1]) / leg if leg > 0 else 0.0
    return interpolate(points[i - 1], points[i], fraction)
