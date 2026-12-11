import pytest

from planner.domain import RiskLevel as R
from planner.domain import RouteSummary
from planner.ranking import recommend, summarise

from .factories import WEATHER_BY_LEVEL, checkpoint, straight_route


def summary(
    *, no_travel: float = 0, severe: float = 0, high: float = 0, avg: float = 0, hours: float = 10
) -> RouteSummary:
    miles = dict.fromkeys(R, 0.0)
    miles[R.NO_TRAVEL], miles[R.SEVERE], miles[R.HIGH] = no_travel, severe, high
    return RouteSummary(
        distance_mi=500,
        duration_s=hours * 3600,
        miles_by_level=miles,
        average_risk=avg,
        worst_level=R.LOW,
    )


def test_summarise_totals_miles_per_level_and_weights_the_average() -> None:
    checkpoints = [
        checkpoint(WEATHER_BY_LEVEL[R.LOW], span_mi=50),
        checkpoint(WEATHER_BY_LEVEL[R.HIGH], span_mi=30),
        checkpoint(WEATHER_BY_LEVEL[R.SEVERE], span_mi=20),
    ]
    result = summarise(straight_route(miles=100), checkpoints)

    assert result.miles_by_level[R.LOW] == 50
    assert result.miles_by_level[R.HIGH] == 30
    assert result.miles_by_level[R.SEVERE] == 20
    assert result.miles_by_level[R.NO_TRAVEL] == 0
    # (0*50 + 2*30 + 3*20) / 100
    assert result.average_risk == pytest.approx(1.2)
    assert result.worst_level == R.SEVERE


def test_fewest_severe_miles_wins_over_everything_after_it() -> None:
    routes = [
        summary(severe=10, high=0, avg=0.1, hours=5),
        summary(severe=0, high=80, avg=1.5, hours=12),
    ]
    result = recommend(routes)
    assert result.route_index == 1
    assert "Severe" in result.reason


def test_high_miles_break_a_severe_tie() -> None:
    routes = [summary(severe=5, high=40, hours=5), summary(severe=5, high=10, hours=9)]
    result = recommend(routes)
    assert result.route_index == 1
    assert "High" in result.reason


def test_average_risk_breaks_a_high_tie() -> None:
    routes = [summary(avg=0.80, hours=5), summary(avg=0.40, hours=9)]
    result = recommend(routes)
    assert result.route_index == 1
    assert "average risk" in result.reason


def test_travel_time_breaks_an_average_risk_tie() -> None:
    # 0.401 and 0.404 are the same risk to two decimals, so time decides.
    routes = [summary(avg=0.401, hours=9), summary(avg=0.404, hours=8)]
    result = recommend(routes)
    assert result.route_index == 1
    assert "travel time" in result.reason


def test_no_travel_miles_rank_below_any_amount_of_severe() -> None:
    routes = [summary(no_travel=5, hours=5), summary(severe=200, hours=12)]
    result = recommend(routes)
    assert result.route_index == 1
    assert result.travel_advised is True


def test_when_every_route_has_no_travel_the_least_bad_is_flagged() -> None:
    routes = [summary(no_travel=40), summary(no_travel=15), summary(no_travel=60)]
    result = recommend(routes)
    assert result.route_index == 1
    assert result.travel_advised is False
    assert "No Travel" in result.reason


def test_identical_routes_keep_the_providers_first_choice() -> None:
    result = recommend([summary(), summary(), summary()])
    assert result.route_index == 0
    assert result.reason == "All routes scored the same"


def test_single_route() -> None:
    assert recommend([summary()]).reason == "Only one route was available"


def test_recommend_requires_a_route() -> None:
    with pytest.raises(ValueError, match="at least one"):
        recommend([])
