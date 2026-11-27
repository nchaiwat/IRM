"""
Request Context Utilities — Thread/Async-safe ContextVar for capturing real client IP per HTTP request.
Compliant with Central IAM Enterprise Specification v2.15.0.
"""

from contextvars import ContextVar
from fastapi import Request

current_request_ip: ContextVar[str | None] = ContextVar("current_request_ip", default=None)


def extract_first_ip(request: Request) -> str:
    """
    Extract real client IP from reverse proxy headers (first hop in comma-separated list),
    falling back to request.client.host or '127.0.0.1'.
    """
    for header in ("x-forwarded-for", "x-real-ip", "cf-connecting-ip"):
        raw = request.headers.get(header)
        if raw:
            first_ip = raw.split(",")[0].strip()
            if first_ip:
                return first_ip[:50]
    if request.client and request.client.host:
        return request.client.host[:50]
    return "127.0.0.1"
