"""Build the grid of points that the weather heatmap is drawn from.

The grid covers the band of land within ``buffer_mi`` of any route. Cell size
grows until the grid fits in ``max_points``, which bounds the number of
weather lookups however long the trip is.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

from .domain import LatLon, Route
from .geo import EARTH_RADIUS_MI

_MILES_PER_DEG_LAT = math.radians(1) * EARTH_RADIUS_MI
_START_CELL_MI = 12.0
_GROWTH = 1.2


@dataclass(frozen=True, slots=True)
class CorridorGrid:
    points: tuple[LatLon, ...]
    lat_step_deg: float
    lon_step_deg: float


def corridor_grid(
    routes: Sequence[Route], buffer_mi: float = 30.0, max_points: int = 240
) -> CorridorGrid:
    anchors = [point for route in routes for point in route.points]
    if not anchors:
        raise ValueError("at least one route point is required")
    mean_lat = sum(point.lat for point in anchors) / len(anchors)
    miles_per_deg_lon = _MILES_PER_DEG_LAT * max(0.1, math.cos(math.radians(mean_lat)))

    cell_mi = _START_CELL_MI
    while True:
        lat_step = cell_mi / _MILES_PER_DEG_LAT
        lon_step = cell_mi / miles_per_deg_lon
        cells = _cells_near(anchors, lat_step, lon_step, reach=math.ceil(buffer_mi / cell_mi))
        if len(cells) <= max_points:
            break
        cell_mi *= _GROWTH

    points = tuple(
        LatLon(round(row * lat_step, 4), round(column * lon_step, 4))
        for row, column in sorted(cells)
    )
    return CorridorGrid(points=points, lat_step_deg=lat_step, lon_step_deg=lon_step)


def _cells_near(
    anchors: Sequence[LatLon], lat_step: float, lon_step: float, reach: int
) -> set[tuple[int, int]]:
    """Grid cells within ``reach`` cells (as a disc) of any anchor point."""
    offsets = [
        (d_row, d_column)
        for d_row in range(-reach, reach + 1)
        for d_column in range(-reach, reach + 1)
        if d_row * d_row + d_column * d_column <= reach * reach
    ]
    centres = {(round(p.lat / lat_step), round(p.lon / lon_step)) for p in anchors}
    return {
        (row + d_row, column + d_column) for row, column in centres for d_row, d_column in offsets
    }
