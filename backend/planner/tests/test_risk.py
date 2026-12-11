import pytest

from planner.domain import RiskLevel as R
from planner.risk import RAIN_IN_HR_BANDS, SNOW_IN_HR_BANDS, WIND_MPH_BANDS, assess, classify

from .factories import weather


@pytest.mark.parametrize(
    ("wind_mph", "expected"),
    [
        (0, R.LOW),
        (24.9, R.LOW),
        (25, R.MODERATE),
        (34.9, R.MODERATE),
        (35, R.HIGH),
        (44.9, R.HIGH),
        (45, R.SEVERE),
        (54.9, R.SEVERE),
        (55, R.NO_TRAVEL),
        (90, R.NO_TRAVEL),
    ],
)
def test_wind_bands(wind_mph: float, expected: R) -> None:
    assert classify(wind_mph, WIND_MPH_BANDS) == expected


@pytest.mark.parametrize(
    ("rain_in_hr", "expected"),
    [
        (0, R.LOW),
        (0.09, R.LOW),
        (0.10, R.MODERATE),
        (0.24, R.MODERATE),
        (0.25, R.HIGH),
        (0.49, R.HIGH),
        (0.50, R.SEVERE),
        (1.00, R.SEVERE),  # the brief says No Travel is strictly above 1.00
        (1.01, R.NO_TRAVEL),
    ],
)
def test_rain_bands(rain_in_hr: float, expected: R) -> None:
    assert classify(rain_in_hr, RAIN_IN_HR_BANDS) == expected


@pytest.mark.parametrize(
    ("snow_in_hr", "expected"),
    [
        (0, R.LOW),
        (0.49, R.LOW),
        (0.5, R.MODERATE),
        (0.99, R.MODERATE),
        (1.0, R.HIGH),
        (1.99, R.HIGH),
        (2.0, R.SEVERE),
        (3.0, R.SEVERE),  # the brief says No Travel is strictly above 3.0
        (3.01, R.NO_TRAVEL),
    ],
)
def test_snow_bands(snow_in_hr: float, expected: R) -> None:
    assert classify(snow_in_hr, SNOW_IN_HR_BANDS) == expected


@pytest.mark.parametrize(
    ("wind_mph", "load_lb", "expected"),
    [
        # 55 mph or more: No Travel for any load.
        (55, 0, R.NO_TRAVEL),
        (55, 80_000, R.NO_TRAVEL),
        # 45-54 mph: No Travel only above 30,000 lb.
        (45, 30_000, R.SEVERE),
        (45, 30_001, R.NO_TRAVEL),
        (54.9, 30_001, R.NO_TRAVEL),
        (50, 10_000, R.SEVERE),
        # 35-44 mph: Severe only above 40,000 lb.
        (35, 40_000, R.HIGH),
        (35, 40_001, R.SEVERE),
        (44.9, 40_001, R.SEVERE),
        (40, 35_000, R.HIGH),
        # Below 35 mph the load makes no difference.
        (34.9, 80_000, R.MODERATE),
        (10, 80_000, R.LOW),
    ],
)
def test_load_rules(wind_mph: float, load_lb: float, expected: R) -> None:
    assert assess(weather(wind=wind_mph), load_lb).level == expected


def test_load_rule_is_reported_only_when_it_changes_the_level() -> None:
    raised = assess(weather(wind=40), load_lb=45_000)
    assert raised.wind_level == R.SEVERE
    assert raised.load_rule is not None
    assert "40,000" in raised.load_rule

    assert assess(weather(wind=40), load_lb=20_000).load_rule is None
    assert assess(weather(wind=60), load_lb=45_000).load_rule is None


def test_level_is_the_worst_condition_and_names_its_drivers() -> None:
    result = assess(weather(wind=30, rain=0.6, snow=0.7), load_lb=0)
    assert (result.wind_level, result.rain_level, result.snow_level) == (
        R.MODERATE,
        R.SEVERE,
        R.MODERATE,
    )
    assert result.level == R.SEVERE
    assert result.drivers == ("rain",)


def test_tied_conditions_are_all_drivers() -> None:
    assert assess(weather(wind=40, snow=1.5), load_lb=0).drivers == ("wind", "snow")


def test_calm_weather_has_no_drivers() -> None:
    result = assess(weather(), load_lb=80_000)
    assert result.level == R.LOW
    assert result.drivers == ()
