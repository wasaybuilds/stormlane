"""Small geodesy helpers. Distances are in statute miles."""

from __future__ import annotations

import math
from collections.abc import Sequence
from itertools import pairwise

from .domain import LatLon

EARTH_RADIUS_MI = 3958.7613
METERS_PER_MILE = 1609.344


def haversine_mi(a: LatLon, b: LatLon) -> float:
    lat_a, lat_b = math.radians(a.lat), math.radians(b.lat)
    d_lat = lat_b - lat_a
    d_lon = math.radians(b.lon - a.lon)
    h = math.sin(d_lat / 2) ** 2 + math.cos(lat_a) * math.cos(lat_b) * math.sin(d_lon / 2) ** 2
    return 2 * EARTH_RADIUS_MI * math.asin(min(1.0, math.sqrt(h)))


def cumulative_miles(points: Sequence[LatLon]) -> list[float]:
    """Distance from the first point to each point, following the line."""
    totals = [0.0]
    for previous, current in pairwise(points):
        totals.append(totals[-1] + haversine_mi(previous, current))
    return totals


def interpolate(a: LatLon, b: LatLon, fraction: float) -> LatLon:
    """Point ``fraction`` of the way from a to b. Linear is fine for short legs."""
    return LatLon(a.lat + (b.lat - a.lat) * fraction, a.lon + (b.lon - a.lon) * fraction)


def simplify(points: Sequence[LatLon], tolerance_mi: float) -> list[LatLon]:
    """Douglas-Peucker simplification: drop points that bend the line by less
    than ``tolerance_mi``. Keeps the payload sent to the map small."""
    if len(points) < 3:
        return list(points)
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        worst_index, worst_distance = -1, tolerance_mi
        for i in range(first + 1, last):
            distance = _distance_to_segment_mi(points[i], points[first], points[last])
            if distance > worst_distance:
                worst_index, worst_distance = i, distance
        if worst_index >= 0:
            keep[worst_index] = True
            stack.append((first, worst_index))
            stack.append((worst_index, last))
    return [point for point, kept in zip(points, keep, strict=True) if kept]


def _distance_to_segment_mi(p: LatLon, a: LatLon, b: LatLon) -> float:
    # Flat-earth projection around the segment; accurate enough at this scale.
    miles_per_deg_lat = math.radians(1) * EARTH_RADIUS_MI
    miles_per_deg_lon = miles_per_deg_lat * math.cos(math.radians(a.lat))
    bx = (b.lon - a.lon) * miles_per_deg_lon
    by = (b.lat - a.lat) * miles_per_deg_lat
    px = (p.lon - a.lon) * miles_per_deg_lon
    py = (p.lat - a.lat) * miles_per_deg_lat
    length_squared = bx * bx + by * by
    t = 0.0 if length_squared == 0 else max(0.0, min(1.0, (px * bx + py * by) / length_squared))
    return math.hypot(px - t * bx, py - t * by)
