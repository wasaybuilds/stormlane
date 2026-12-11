import pytest

from planner.corridor import corridor_grid
from planner.geo import haversine_mi

from .factories import straight_route


def test_grid_stays_within_the_point_budget() -> None:
    grid = corridor_grid([straight_route(miles=1500)], buffer_mi=30, max_points=180)
    assert 0 < len(grid.points) <= 180
    assert len(set(grid.points)) == len(grid.points)


def test_grid_points_lie_near_the_route() -> None:
    route = straight_route(miles=200)
    grid = corridor_grid([route], buffer_mi=30, max_points=180)
    cell_mi = grid.lat_step_deg * 69.1
    for point in grid.points:
        nearest = min(haversine_mi(point, route_point) for route_point in route.points)
        assert nearest <= 30 + 2 * cell_mi


def test_grid_covers_both_ends_of_the_route() -> None:
    route = straight_route(miles=300)
    grid = corridor_grid([route])
    for end in (route.points[0], route.points[-1]):
        assert min(haversine_mi(end, point) for point in grid.points) < 15


def test_grid_requires_route_points() -> None:
    with pytest.raises(ValueError, match="route point"):
        corridor_grid([])
