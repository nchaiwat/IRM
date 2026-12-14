"""
In-App Bot Defense & Anti-Brute-Force Utility — Enterprise Central IAM Integration v2.10.0
3-Layer Defense Architecture:
  Layer 1: Sliding-Window IP Rate Limiter (10 req / 60s + Corporate Whitelist)
  Layer 2: Decoy Honeypot Trap (corporate_fax / security_honey)
  Layer 3: Submission Velocity & Timing Guard (< 400ms rejection)
Compliant with ISO 27001 (Control A.9.4.2 & A.12.4.1).
"""

import hashlib
import hmac
import secrets
import threading
import time
from typing import Dict, List, Optional, Tuple
from fastapi import HTTPException, Request, status

DEFAULT_RATE_LIMIT = 10  # Max requests per window
DEFAULT_WINDOW_SECONDS = 60  # Sliding window in seconds


class SlidingWindowRateLimiter:
    """In-Memory Sliding-Window Rate Limiter per Client IP."""

    def __init__(
        self,
        limit: int = DEFAULT_RATE_LIMIT,
        window: int = DEFAULT_WINDOW_SECONDS,
        use_default_whitelist: bool = True,
    ):
        self.limit = limit
        self.window = window
        self.records: Dict[str, List[float]] = {}
        self.lock = threading.Lock()
        # Predefined Corporate Whitelist (ISO 27001 / CIAM Spec Section 1.3 & F.2)
        self.whitelist = (
            {
                "127.0.0.1",
                "::1",
                "localhost",
                "172.18.0.1",       # Docker bridge gateway host
                "157.173.219.153",  # Central IAM Production VPS
                "49.231.185.245",   # Window Asia HQ Gateway WAN (Egress IP)
                "58.8.190.63",      # Branch Office
            }
            if use_default_whitelist
            else set()
        )

    def add_whitelist(self, ip: str) -> None:
        if ip and ip.strip():
            with self.lock:
                self.whitelist.add(ip.strip())

    def is_allowed(self, ip: str) -> Tuple[bool, int]:
        """
        Check if client IP is within allowed threshold.
        Returns:
            (is_allowed: bool, retry_after_seconds: int)
        """
        clean_ip = ip.strip() if ip else "unknown"
        if clean_ip in self.whitelist:
            return True, 0

        now = time.time()
        with self.lock:
            # Filter timestamps within current sliding window
            timestamps = [t for t in self.records.get(clean_ip, []) if t > (now - self.window)]
            if len(timestamps) >= self.limit:
                retry_after = max(1, int(timestamps[0] + self.window - now))
                self.records[clean_ip] = timestamps
                return False, retry_after

            timestamps.append(now)
            self.records[clean_ip] = timestamps
            return True, 0


# Global Singleton Rate Limiter (Login / SSO Callback)
spoke_rate_limiter = SlidingWindowRateLimiter(limit=10, window=60, use_default_whitelist=True)

# Scoped Rate Limiters (OWASP API4 / API6:2023)
auth_aux_rate_limiter = SlidingWindowRateLimiter(limit=20, window=60, use_default_whitelist=True)
ai_chat_rate_limiter = SlidingWindowRateLimiter(limit=30, window=60, use_default_whitelist=False)
notification_rate_limiter = SlidingWindowRateLimiter(limit=15, window=60, use_default_whitelist=False)
portal_rate_limiter = SlidingWindowRateLimiter(limit=60, window=60, use_default_whitelist=False)


def enforce_rate_limit(
    limiter: SlidingWindowRateLimiter,
    key: str,
    message_prefix: str = "คำขอถี่เกินกำหนด",
) -> None:
    """Enforce rate limit on a key and raise HTTP 429 with Retry-After when exceeded."""
    allowed, retry_after = limiter.is_allowed(key)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"{message_prefix} กรุณารอ {retry_after} วินาที แล้วลองใหม่อีกครั้ง",
            headers={"Retry-After": str(retry_after)},
        )


def extract_client_ip(request: Request) -> str:
    """Extract real client IP prioritizing Cloudflare & Reverse Proxy headers."""
    for header in ("cf-connecting-ip", "x-forwarded-for", "x-real-ip"):
        val = request.headers.get(header)
        if val:
            ip = val.split(",")[0].strip()
            if ip:
                return ip
    return request.client.host if request.client else "127.0.0.1"


def create_login_challenge(secret_key: str, min_elapsed_ms: int = 350) -> dict:
    """Generate a server-signed HMAC challenge token for clock-skew-proof submission velocity verification."""
    ts_ms = int(time.time() * 1000)
    nonce = secrets.token_hex(8)
    sig = hmac.new(
        secret_key.encode("utf-8"),
        f"{ts_ms}.{nonce}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return {
        "challenge_token": f"{ts_ms}.{nonce}.{sig}",
        "server_ts_ms": ts_ms,
        "min_elapsed_ms": min_elapsed_ms,
    }


def verify_login_challenge(
    token: str,
    secret_key: str,
    min_elapsed_ms: int = 350,
    max_age_ms: int = 24 * 3600 * 1000,
) -> Tuple[bool, Optional[int], str]:
    """
    Verify server-signed login challenge using server clock delta only.
    Returns: (is_valid, delta_ms, reason_code)
    """
    parts = (token or "").strip().split(".")
    if len(parts) != 3:
        return False, None, "INVALID_SIGNATURE"

    ts_str, nonce, sig = parts
    if not ts_str.isdigit() or not nonce or not sig:
        return False, None, "INVALID_SIGNATURE"

    expected = hmac.new(
        secret_key.encode("utf-8"),
        f"{ts_str}.{nonce}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return False, None, "INVALID_SIGNATURE"

    delta_ms = int(time.time() * 1000) - int(ts_str)
    if delta_ms < min_elapsed_ms:
        return False, delta_ms, "TOO_FAST"
    if delta_ms > max_age_ms:
        return False, delta_ms, "EXPIRED_CHALLENGE"
    return True, delta_ms, "OK"
