"""HTTP endpoints. Views validate, call the planner and serialise; no logic here."""

from __future__ import annotations

import logging
from typing import Any

from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView, exception_handler

from . import providers
from .domain import LatLon
from .exceptions import PlannerError
from .presenters import place_payload, plan_payload
from .serializers import GeocodeQuerySerializer, PlanRequestSerializer
from .services import plan_trip

logger = logging.getLogger(__name__)


class PlanThrottle(AnonRateThrottle):
    scope = "plan"


class GeocodeThrottle(AnonRateThrottle):
    scope = "geocode"


class HealthView(APIView):
    throttle_classes = ()

    def get(self, request: Request) -> Response:
        return Response({"status": "ok"})


class GeocodeView(APIView):
    throttle_classes = (GeocodeThrottle,)

    def get(self, request: Request) -> Response:
        query = GeocodeQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        places = providers.geocoding_provider().search(query.validated_data["q"])
        return Response({"results": [place_payload(place) for place in places]})


class PlanView(APIView):
    throttle_classes = (PlanThrottle,)

    def post(self, request: Request) -> Response:
        body = PlanRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        plan = plan_trip(
            origin=LatLon(**data["origin"]),
            destination=LatLon(**data["destination"]),
            departure=data["departure"],
            load_lb=data["load_lb"],
            interval_mi=data["interval_mi"],
            routing=providers.routing_provider(),
            weather=providers.weather_provider(),
        )
        return Response(plan_payload(plan))


def api_exception_handler(exc: Exception, context: dict[str, Any]) -> Response | None:
    """Give every error the same shape: {"error": {"code", "message", "fields"?}}."""
    if isinstance(exc, PlannerError):
        return _error(exc.code, exc.message, exc.status_code)
    if isinstance(exc, ValidationError):
        response = _error("invalid_request", "Some fields are invalid.", exc.status_code)
        response.data["error"]["fields"] = exc.detail
        return response
    if isinstance(exc, APIException):
        return _error(exc.default_code, str(exc.detail), exc.status_code)

    handled = exception_handler(exc, context)
    if handled is not None:
        return handled
    logger.exception("Unhandled error in %s", context.get("view"))
    return _error("server_error", "Something went wrong.", status.HTTP_500_INTERNAL_SERVER_ERROR)


def _error(code: str, message: str, status_code: int) -> Response:
    return Response({"error": {"code": code, "message": message}}, status=status_code)
