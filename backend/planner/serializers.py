"""Request validation."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from django.utils import timezone
from rest_framework import serializers

from .sampling import ALLOWED_INTERVALS_MI

MAX_LOAD_LB = 150_000
# Open-Meteo forecasts 16 days; leave room for the trip itself and the heatmap.
MAX_DEPARTURE_AHEAD = timedelta(days=12)
# Lets a form that was filled in a few minutes ago still submit.
PAST_DEPARTURE_GRACE = timedelta(hours=1)


class PointSerializer(serializers.Serializer[dict[str, float]]):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)


class PlanRequestSerializer(serializers.Serializer[dict[str, Any]]):
    origin = PointSerializer()
    destination = PointSerializer()
    departure = serializers.DateTimeField()
    load_lb = serializers.FloatField(min_value=0, max_value=MAX_LOAD_LB)
    interval_mi = serializers.ChoiceField(choices=ALLOWED_INTERVALS_MI, default=25)

    def validate_departure(self, value: datetime) -> datetime:
        now = timezone.now()
        if value < now - PAST_DEPARTURE_GRACE:
            raise serializers.ValidationError("Departure cannot be in the past.")
        if value > now + MAX_DEPARTURE_AHEAD:
            raise serializers.ValidationError(
                f"Departure must be within {MAX_DEPARTURE_AHEAD.days} days; "
                "forecasts do not reach further."
            )
        return value

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if attrs["origin"] == attrs["destination"]:
            raise serializers.ValidationError("Origin and destination must differ.")
        return attrs


class GeocodeQuerySerializer(serializers.Serializer[dict[str, str]]):
    q = serializers.CharField(min_length=3, max_length=200, trim_whitespace=True)
