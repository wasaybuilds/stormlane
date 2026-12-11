"""Weather risk classification.

The thresholds and load rules from the brief live in the tables below, so a
rule change is a data change. Ranges in the brief leave their shared edges
open (for example rain "0.10-0.25" and "0.25-0.50"); a value on an edge is
placed in the higher band, except where the brief gives a strict ">" for the
No Travel band.
"""

from __future__ import annotations

from dataclasses import dataclass

from .domain import RiskAssessment, RiskLevel, WeatherSample


@dataclass(frozen=True, slots=True)
class Band:
    """A value reaches ``level`` at ``minimum`` (or only above it if exclusive)."""

    level: RiskLevel
    minimum: float
    exclusive: bool = False

    def reached_by(self, value: float) -> bool:
        return value > self.minimum if self.exclusive else value >= self.minimum


# Bands are listed from worst to mildest; the first one reached wins.
WIND_MPH_BANDS: tuple[Band, ...] = (
    Band(RiskLevel.NO_TRAVEL, 55.0),
    Band(RiskLevel.SEVERE, 45.0),
    Band(RiskLevel.HIGH, 35.0),
    Band(RiskLevel.MODERATE, 25.0),
)
RAIN_IN_HR_BANDS: tuple[Band, ...] = (
    Band(RiskLevel.NO_TRAVEL, 1.00, exclusive=True),
    Band(RiskLevel.SEVERE, 0.50),
    Band(RiskLevel.HIGH, 0.25),
    Band(RiskLevel.MODERATE, 0.10),
)
SNOW_IN_HR_BANDS: tuple[Band, ...] = (
    Band(RiskLevel.NO_TRAVEL, 3.0, exclusive=True),
    Band(RiskLevel.SEVERE, 2.0),
    Band(RiskLevel.HIGH, 1.0),
    Band(RiskLevel.MODERATE, 0.5),
)


@dataclass(frozen=True, slots=True)
class LoadRule:
    """Raise the wind level when a heavy load meets wind in [min, max) mph."""

    wind_min_mph: float
    wind_max_mph: float
    load_over_lb: float
    level: RiskLevel

    def applies(self, wind_mph: float, load_lb: float) -> bool:
        return self.wind_min_mph <= wind_mph < self.wind_max_mph and load_lb > self.load_over_lb

    @property
    def description(self) -> str:
        return (
            f"Wind {self.wind_min_mph:.0f}-{self.wind_max_mph - 1:.0f} mph with a load over "
            f"{self.load_over_lb:,.0f} lb is {self.level.label}"
        )


# "55 mph or more is No Travel for any load" is already the top wind band.
LOAD_RULES: tuple[LoadRule, ...] = (
    LoadRule(wind_min_mph=45.0, wind_max_mph=55.0, load_over_lb=30_000, level=RiskLevel.NO_TRAVEL),
    LoadRule(wind_min_mph=35.0, wind_max_mph=45.0, load_over_lb=40_000, level=RiskLevel.SEVERE),
)


def classify(value: float, bands: tuple[Band, ...]) -> RiskLevel:
    for band in bands:
        if band.reached_by(value):
            return band.level
    return RiskLevel.LOW


def assess(weather: WeatherSample, load_lb: float) -> RiskAssessment:
    """Classify one weather sample for a truck carrying ``load_lb`` pounds."""
    wind_level = classify(weather.wind_mph, WIND_MPH_BANDS)
    load_rule: str | None = None
    for rule in LOAD_RULES:
        if rule.applies(weather.wind_mph, load_lb) and rule.level > wind_level:
            wind_level = rule.level
            load_rule = rule.description

    rain_level = classify(weather.rain_in_hr, RAIN_IN_HR_BANDS)
    snow_level = classify(weather.snow_in_hr, SNOW_IN_HR_BANDS)
    by_condition = {"wind": wind_level, "rain": rain_level, "snow": snow_level}
    level = max(by_condition.values())
    drivers = (
        tuple(name for name, condition_level in by_condition.items() if condition_level == level)
        if level > RiskLevel.LOW
        else ()
    )
    return RiskAssessment(
        level=level,
        wind_level=wind_level,
        rain_level=rain_level,
        snow_level=snow_level,
        drivers=drivers,
        load_rule=load_rule,
    )
