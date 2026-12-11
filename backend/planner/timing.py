"""Build a route's travel-time profile from what a routing provider returns."""

from __future__ import annotations

from collections.abc import Iterable

from .domain import TimingPoint


def timing_profile(
    marks: Iterable[tuple[float, float]], distance_mi: float, duration_s: float
) -> tuple[TimingPoint, ...]:
    """Normalise raw (distance, elapsed) marks into a profile for one route.

    ``marks`` may be in any consistent units. They are rescaled so the profile
    starts at zero and ends exactly at ``distance_mi`` and ``duration_s``, the
    totals the rest of the planner uses. Marks that go backwards are dropped.
    Returns an empty profile when the marks cannot describe the route.
    """
    kept: list[tuple[float, float]] = []
    for distance, elapsed in marks:
        if kept and (distance <= kept[-1][0] or elapsed < kept[-1][1]):
            continue
        kept.append((distance, elapsed))
    if len(kept) < 2:
        return ()
    (first_distance, first_elapsed), (last_distance, last_elapsed) = kept[0], kept[-1]
    distance_range = last_distance - first_distance
    elapsed_range = last_elapsed - first_elapsed
    if distance_range <= 0 or elapsed_range <= 0:
        return ()
    return tuple(
        TimingPoint(
            distance_mi=(distance - first_distance) / distance_range * distance_mi,
            elapsed_s=(elapsed - first_elapsed) / elapsed_range * duration_s,
        )
        for distance, elapsed in kept
    )
