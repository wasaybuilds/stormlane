"""Summarise routes and pick the one to recommend."""

from __future__ import annotations

from collections.abc import Sequence

from .domain import Checkpoint, Recommendation, RiskLevel, Route, RouteSummary

# Average risk is compared to two decimals so that noise in the forecast does
# not outrank a real difference in travel time.
_AVERAGE_RISK_DECIMALS = 2
_MILES_DECIMALS = 1


def summarise(route: Route, checkpoints: Sequence[Checkpoint]) -> RouteSummary:
    miles_by_level = dict.fromkeys(RiskLevel, 0.0)
    weighted_risk = 0.0
    for checkpoint in checkpoints:
        miles_by_level[checkpoint.risk.level] += checkpoint.stop.span_mi
        weighted_risk += int(checkpoint.risk.level) * checkpoint.stop.span_mi
    total_mi = sum(miles_by_level.values())
    return RouteSummary(
        distance_mi=route.distance_mi,
        duration_s=route.duration_s,
        miles_by_level=miles_by_level,
        average_risk=weighted_risk / total_mi if total_mi > 0 else 0.0,
        worst_level=max((c.risk.level for c in checkpoints), default=RiskLevel.LOW),
    )


def sort_key(summary: RouteSummary) -> tuple[float, float, float, float, float]:
    """Lower is better, compared left to right.

    The brief orders by Severe miles, High miles, average risk, then travel
    time. No Travel miles come first here because they are worse than Severe.
    """
    miles = summary.miles_by_level
    return (
        round(miles[RiskLevel.NO_TRAVEL], _MILES_DECIMALS),
        round(miles[RiskLevel.SEVERE], _MILES_DECIMALS),
        round(miles[RiskLevel.HIGH], _MILES_DECIMALS),
        round(summary.average_risk, _AVERAGE_RISK_DECIMALS),
        summary.duration_s,
    )


_CRITERIA = (
    "fewest No Travel miles",
    "fewest Severe miles",
    "fewest High miles",
    "lowest average risk",
    "shortest travel time",
)


def recommend(summaries: Sequence[RouteSummary]) -> Recommendation:
    """Pick the best route and say which criterion decided it."""
    if not summaries:
        raise ValueError("at least one route is required")
    keys = [sort_key(summary) for summary in summaries]
    order = sorted(range(len(summaries)), key=lambda i: keys[i])
    best = order[0]
    travel_advised = summaries[best].miles_by_level[RiskLevel.NO_TRAVEL] == 0

    if len(order) == 1:
        reason = "Only one route was available"
    else:
        best_key, runner_up_key = keys[best], keys[order[1]]
        deciding = next(
            (i for i, (a, b) in enumerate(zip(best_key, runner_up_key, strict=True)) if a != b),
            None,
        )
        reason = (
            f"Chosen for the {_CRITERIA[deciding]}"
            if deciding is not None
            else "All routes scored the same"
        )
    if not travel_advised:
        reason += "; every route has No Travel conditions at this departure time"
    return Recommendation(route_index=best, reason=reason, travel_advised=travel_advised)
