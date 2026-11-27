"""
Session Activity & Idle Timeout Tracking Service (Enterprise CIAM Specification v2.15.0, Section H).
Tracks per-user `last_activity_at` and `revoked_at` in Redis with seamless In-Memory fallback,
enforcing server-side idle session expiration and instant session revocation (1-Click Offboarding).
"""

import logging
import time
from typing import Optional, Tuple

import redis.asyncio as aioredis

from app.config import get_settings

logger = logging.getLogger("ciam.session_activity")

SESSION_TTL_SECONDS = 86400  # 24 hours storage window for activity/revocation markers
_ACTIVITY_PREFIX = "irm:session_activity:"
_REVOKED_PREFIX = "irm:session_revoked_at:"

# In-memory fallback stores (used when Redis is unreachable, e.g., standalone tests)
_MEM_LAST_ACTIVITY: dict[str, float] = {}
_MEM_REVOKED_AT: dict[str, float] = {}
_REDIS_BACKOFF_UNTIL: float = 0.0


def _norm_user(username: str) -> str:
    return (username or "").strip().lower()


async def _get_redis_client() -> Optional[aioredis.Redis]:
    global _REDIS_BACKOFF_UNTIL
    now = time.time()
    if now < _REDIS_BACKOFF_UNTIL:
        return None
    settings = get_settings()
    try:
        client = aioredis.Redis(
            host=settings.REDIS_HOST,
            port=settings.REDIS_PORT,
            decode_responses=True,
            socket_connect_timeout=0.5,
            socket_timeout=0.5,
        )
        return client
    except Exception:
        _REDIS_BACKOFF_UNTIL = now + 30.0
        return None


def _trip_redis_backoff() -> None:
    global _REDIS_BACKOFF_UNTIL
    _REDIS_BACKOFF_UNTIL = time.time() + 30.0


async def touch_session_activity(username: str, clear_revocation: bool = False) -> float:
    """Record current timestamp as user's last activity (and optionally clear revocation on fresh login)."""
    key = _norm_user(username)
    now = time.time()
    _MEM_LAST_ACTIVITY[key] = now
    if clear_revocation:
        _MEM_REVOKED_AT.pop(key, None)

    client = await _get_redis_client()
    if client is not None:
        try:
            await client.set(f"{_ACTIVITY_PREFIX}{key}", str(now), ex=SESSION_TTL_SECONDS)
            if clear_revocation:
                await client.delete(f"{_REVOKED_PREFIX}{key}")
        except Exception as exc:
            logger.debug("Redis unavailable in touch_session_activity, using memory fallback: %s", exc)
            _trip_redis_backoff()
        finally:
            try:
                await client.aclose()
            except Exception:
                pass
    return now


async def get_last_activity(username: str) -> Optional[float]:
    """Retrieve last recorded activity epoch seconds for user."""
    key = _norm_user(username)
    client = await _get_redis_client()
    if client is not None:
        try:
            val = await client.get(f"{_ACTIVITY_PREFIX}{key}")
            if val is not None:
                return float(val)
        except Exception as exc:
            logger.debug("Redis unavailable in get_last_activity, using memory fallback: %s", exc)
            _trip_redis_backoff()
        finally:
            try:
                await client.aclose()
            except Exception:
                pass
    return _MEM_LAST_ACTIVITY.get(key)


async def get_revoked_at(username: str) -> Optional[float]:
    """Retrieve revocation timestamp epoch seconds if user's sessions were revoked."""
    key = _norm_user(username)
    client = await _get_redis_client()
    if client is not None:
        try:
            val = await client.get(f"{_REVOKED_PREFIX}{key}")
            if val is not None:
                return float(val)
        except Exception as exc:
            logger.debug("Redis unavailable in get_revoked_at, using memory fallback: %s", exc)
            _trip_redis_backoff()
        finally:
            try:
                await client.aclose()
            except Exception:
                pass
    return _MEM_REVOKED_AT.get(key)


async def revoke_user_sessions(username: str) -> None:
    """Immediately invalidate active sessions for user (used on logout, idle timeout, and 1-Click Offboarding)."""
    key = _norm_user(username)
    now = time.time()
    _MEM_LAST_ACTIVITY.pop(key, None)
    _MEM_REVOKED_AT[key] = now

    client = await _get_redis_client()
    if client is not None:
        try:
            await client.delete(f"{_ACTIVITY_PREFIX}{key}")
            await client.set(f"{_REVOKED_PREFIX}{key}", str(now), ex=SESSION_TTL_SECONDS)
        except Exception as exc:
            logger.debug("Redis unavailable in revoke_user_sessions, using memory fallback: %s", exc)
            _trip_redis_backoff()
        finally:
            try:
                await client.aclose()
            except Exception:
                pass


async def check_and_slide_session(
    username: str,
    token_iat: Optional[float],
    idle_timeout_minutes: int,
) -> Tuple[bool, Optional[str]]:
    """
    Verify session has not been revoked and has not exceeded idle timeout.
    On success, performs sliding reset of `last_activity_at`.

    Returns:
        (is_valid, failure_reason) where failure_reason is None | 'revoked' | 'idle_timeout'
    """
    now = time.time()

    revoked_at = await get_revoked_at(username)
    if revoked_at is not None and (token_iat is None or float(token_iat) <= revoked_at):
        return False, "revoked"

    last_activity = await get_last_activity(username)
    idle_limit_seconds = max(60, int(idle_timeout_minutes) * 60)
    if last_activity is not None and (now - last_activity) > idle_limit_seconds:
        await revoke_user_sessions(username)
        return False, "idle_timeout"

    await touch_session_activity(username, clear_revocation=False)
    return True, None
