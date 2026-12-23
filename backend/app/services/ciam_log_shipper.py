"""
Centralized Spoke-to-CIAM Log Shipper (Non-Blocking, Best-Effort, Zero .env Dependency).
Compliant with Window Asia Enterprise Central IAM Integration Specification v2.20.0 (Section 17.3 & 17.4).

Reuses existing `ciam_base_url` and `management_api_key` from `system_settings` (Zero Redundant Settings).
"""

import asyncio
import json
import logging
import time
from typing import Any

import httpx
from sqlalchemy import select

from app.config import get_settings
from app.database import AsyncSessionLocal
from app.models.system_setting import SystemSetting
from app.services.event_taxonomy import redact_sensitive_data
from app.utils.url_guard import validate_outbound_url

logger = logging.getLogger("ciam.log_shipper")

SPOKE_APP_CODE = "irm"
SHIP_TIMEOUT_SECONDS = 2.5
_CONFIG_CACHE_TTL = 60.0

_cached_shipper_cfg: tuple[str, str] | None = None
_cached_at: float = 0.0


def invalidate_shipper_cache() -> None:
    """Clear cached CIAM log shipper configuration so updates apply immediately."""
    global _cached_shipper_cfg, _cached_at
    _cached_shipper_cfg = None
    _cached_at = 0.0


async def _get_shipper_config() -> tuple[str, str]:
    """Load (ciam_base_url, management_api_key) dynamically from system_settings with 60s in-memory cache."""
    global _cached_shipper_cfg, _cached_at
    now = time.time()
    if _cached_shipper_cfg is not None and (now - _cached_at < _CONFIG_CACHE_TTL):
        return _cached_shipper_cfg

    try:
        async with AsyncSessionLocal() as session:
            stmt = select(SystemSetting).where(
                SystemSetting.key.in_(["ciam_base_url", "management_api_key"])
            )
            rows = (await session.execute(stmt)).scalars().all()
            s_map = {r.key: (r.value or "").strip() for r in rows}
            base_url = s_map.get("ciam_base_url", "").rstrip("/")
            api_key = s_map.get("management_api_key", "")
            _cached_shipper_cfg = (base_url, api_key)
            _cached_at = now
            return _cached_shipper_cfg
    except Exception as exc:
        logger.debug("CIAM log shipper config load skipped: %s", exc)
        return ("", "")


def _parse_and_redact_details(details_raw: Any) -> dict[str, Any]:
    """Convert raw details text/dict/list into a safely redacted JSON dictionary."""
    if details_raw is None:
        return {}
    if isinstance(details_raw, dict):
        return redact_sensitive_data(details_raw)
    if isinstance(details_raw, list):
        return {"items": redact_sensitive_data(details_raw)}
    if isinstance(details_raw, str):
        text = details_raw.strip()
        if not text:
            return {}
        try:
            parsed = json.loads(text)
            if isinstance(parsed, dict):
                return redact_sensitive_data(parsed)
            return {"value": redact_sensitive_data(parsed)}
        except Exception:
            return {"raw": text[:1000]}
    return {"raw": str(details_raw)[:1000]}


async def ship_transaction_log_to_ciam(log_snapshot: dict[str, Any]) -> None:
    """
    Send a single security/audit event to Central IAM POST /api/v1/logs/ingest.
    Strictly non-blocking best-effort: never raises exceptions into caller flows.
    """
    try:
        base_url, api_key = await _get_shipper_config()
        if not base_url or not api_key:
            return

        is_prod = get_settings().APP_ENV.strip().lower() == "production"
        validated_base = validate_outbound_url(base_url, allow_private_intranet=not is_prod).rstrip("/")
        ingest_url = f"{validated_base}/api/v1/logs/ingest"

        redacted_details = _parse_and_redact_details(log_snapshot.get("details"))

        event_payload = {
            "event_id": log_snapshot["event_id"],
            "action_type": log_snapshot["action_type"],
            "severity": log_snapshot["severity"],
            "actor_username": log_snapshot.get("actor_username") or "system",
            "target_username": log_snapshot.get("target_username"),
            "status": log_snapshot.get("status_upper") or "INFO",
            "reason": log_snapshot.get("message") or "",
            "ip_address": log_snapshot.get("ip_address") or "127.0.0.1 (SYSTEM)",
            "external_event_id": f"irm-tx-{log_snapshot['id']}",
            "occurred_at": log_snapshot.get("occurred_at"),
            "details": redacted_details,
        }

        async with httpx.AsyncClient(timeout=SHIP_TIMEOUT_SECONDS, follow_redirects=False) as client:
            resp = await client.post(
                ingest_url,
                headers={
                    "Content-Type": "application/json",
                    "X-Spoke-App-Code": SPOKE_APP_CODE,
                    "X-Management-API-Key": api_key,
                },
                json={
                    "app_code": SPOKE_APP_CODE,
                    "events": [event_payload],
                },
            )
            if resp.status_code >= 400:
                logger.debug(
                    "CIAM log ingest responded HTTP %s for irm-tx-%s",
                    resp.status_code,
                    log_snapshot.get("id"),
                )
    except Exception as exc:
        logger.debug("CIAM log shipping skipped/failed (best-effort): %s", exc)


def schedule_ciam_log_ship(log_snapshot: dict[str, Any]) -> None:
    """Fire-and-forget scheduler for shipping a committed log entry to Central IAM."""
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(ship_transaction_log_to_ciam(log_snapshot))
    except RuntimeError:
        # No active event loop; keep local transaction_logs intact without blocking.
        pass
