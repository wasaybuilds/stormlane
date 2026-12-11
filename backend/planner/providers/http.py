"""Shared HTTP client for provider calls: timeouts, retries and error mapping."""

from __future__ import annotations

import logging
import time
from collections.abc import Mapping
from typing import Any

import httpx

from ..exceptions import ProviderError, ProviderRateLimited

logger = logging.getLogger(__name__)

_TIMEOUT = httpx.Timeout(20.0, connect=5.0)
_client = httpx.Client(
    timeout=_TIMEOUT,
    transport=httpx.HTTPTransport(retries=2),
    headers={"User-Agent": "stormlane/1.0"},
)


Params = Mapping[str, Any] | list[tuple[str, Any]]


def get_json(provider: str, url: str, params: Params | None = None) -> Any:
    """GET ``url`` and return its JSON body.

    ``provider`` is used in logs and error messages. Query parameters are never
    logged because they can carry an API key.
    """
    started = time.perf_counter()
    try:
        response = _client.get(url, params=params)
    except httpx.HTTPError as error:
        logger.warning("provider=%s outcome=network_error error=%s", provider, type(error).__name__)
        raise ProviderError(f"Could not reach the {provider} service.") from error

    elapsed_ms = (time.perf_counter() - started) * 1000
    logger.info(
        "provider=%s status=%s duration_ms=%.0f", provider, response.status_code, elapsed_ms
    )

    if response.status_code == httpx.codes.TOO_MANY_REQUESTS:
        raise ProviderRateLimited(
            f"The {provider} service is rate limiting requests. Try again shortly."
        )
    if response.is_error:
        raise ProviderError(f"The {provider} service returned an error ({response.status_code}).")
    try:
        return response.json()
    except ValueError as error:
        raise ProviderError(f"The {provider} service returned an unreadable response.") from error
