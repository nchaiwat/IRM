"""
Centralized Spoke-to-CIAM Log Shipper (Non-Blocking, Best-Effort, Zero .env Dependency).
Compliant with Window Asia Enterprise Central IAM Integration Specification v2.20.0 (Section 17.3 & 17.4).

Reuses existing `ciam_base_url` and `management_api_key` from `system_settings` (Zero Redundant Settings).
"""

import asyncio
from datetime import datetime, timezone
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

_cached_shipper_cfg: tuple[str, str, bool] | None = None
_cached_at: float = 0.0


def invalidate_shipper_cache() -> None:
    """Clear cached CIAM log shipper configuration so updates apply immediately."""
    global _cached_shipper_cfg, _cached_at
    _cached_shipper_cfg = None
    _cached_at = 0.0


async def _get_shipper_config(force_refresh: bool = False) -> tuple[str, str, bool]:
    """Load (ciam_base_url, management_api_key, enabled) dynamically from system_settings."""
    global _cached_shipper_cfg, _cached_at
    now = time.time()
    if not force_refresh and _cached_shipper_cfg is not None and (now - _cached_at < _CONFIG_CACHE_TTL):
        return _cached_shipper_cfg

    try:
        async with AsyncSessionLocal() as session:
            stmt = select(SystemSetting).where(
                SystemSetting.key.in_(["ciam_base_url", "management_api_key", "ciam_log_shipping_enabled"])
            )
            rows = (await session.execute(stmt)).scalars().all()
            s_map = {r.key: (r.value or "").strip() for r in rows}
            base_url = s_map.get("ciam_base_url", "").rstrip("/")
            api_key = s_map.get("management_api_key", "")
            raw_enabled = s_map.get("ciam_log_shipping_enabled")
            enabled = True if raw_enabled is None or raw_enabled == "" else raw_enabled.lower() in ("true", "1", "yes")
            _cached_shipper_cfg = (base_url, api_key, enabled)
            _cached_at = now
            return _cached_shipper_cfg
    except Exception as exc:
        logger.debug("CIAM log shipper config load skipped: %s", exc)
        return ("", "", False)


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
        base_url, api_key, enabled = await _get_shipper_config()
        if not enabled or not base_url or not api_key:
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


async def test_ciam_log_ingest(
    base_url_override: str | None = None,
    actor_username: str = "admin",
    client_ip: str = "127.0.0.1",
) -> dict[str, Any]:
    """
    Send a single diagnostic event (event_id 5504) to Central IAM POST /api/v1/logs/ingest
    and return HTTP status, latency, and Thai feedback for the Admin Settings UI.
    """
    base_url, api_key, _ = await _get_shipper_config(force_refresh=True)
    target_base = (base_url_override or base_url or "").strip().rstrip("/")
    if not target_base:
        return {
            "status": "failed",
            "message": "ยังไม่ได้ระบุ Central IAM Base URL",
        }
    if not api_key:
        return {
            "status": "failed",
            "message": "ยังไม่ได้ตั้งค่า Management API Key (Section 7)",
        }

    is_prod = get_settings().APP_ENV.strip().lower() == "production"
    try:
        validated_base = validate_outbound_url(target_base, allow_private_intranet=not is_prod).rstrip("/")
    except ValueError as url_err:
        return {
            "status": "failed",
            "message": f"URL ไม่ผ่านการตรวจสอบความปลอดภัย: {url_err}",
        }

    ingest_url = f"{validated_base}/api/v1/logs/ingest"
    test_event = {
        "event_id": 5504,
        "action_type": "SPOKE_LOG_INGEST_TEST",
        "severity": "INFO",
        "actor_username": actor_username,
        "target_username": None,
        "status": "SUCCESS",
        "reason": f"ทดสอบการส่ง Audit Log จาก IRM ไปยัง Central IAM โดย '{actor_username}'",
        "ip_address": client_ip or "127.0.0.1",
        "external_event_id": f"irm-test-{int(time.time() * 1000)}",
        "occurred_at": datetime.now(timezone.utc).isoformat(),
        "details": {"source": "system_settings_test", "app_code": SPOKE_APP_CODE},
    }

    start = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=5.0, follow_redirects=False) as client:
            resp = await client.post(
                ingest_url,
                headers={
                    "Content-Type": "application/json",
                    "X-Spoke-App-Code": SPOKE_APP_CODE,
                    "X-Management-API-Key": api_key,
                },
                json={"app_code": SPOKE_APP_CODE, "events": [test_event]},
            )
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        if 200 <= resp.status_code < 300:
            return {
                "status": "connected",
                "http_status": resp.status_code,
                "latency_ms": elapsed_ms,
                "endpoint": ingest_url,
                "message": f"ส่ง Log ทดสอบไปยัง Central IAM สำเร็จ (HTTP {resp.status_code}, {elapsed_ms} ms)",
            }
        snippet = (resp.text or "").strip().replace("\n", " ")[:200]
        return {
            "status": "failed",
            "http_status": resp.status_code,
            "latency_ms": elapsed_ms,
            "endpoint": ingest_url,
            "message": f"Central IAM ตอบกลับ HTTP {resp.status_code}: {snippet or 'ไม่สามารถส่ง Log ได้'}",
        }
    except Exception as exc:
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        return {
            "status": "failed",
            "latency_ms": elapsed_ms,
            "endpoint": ingest_url,
            "message": f"ไม่สามารถเชื่อมต่อไปยัง {ingest_url}: {exc}",
        }


def schedule_ciam_log_ship(log_snapshot: dict[str, Any]) -> None:
    """Fire-and-forget scheduler for shipping a committed log entry to Central IAM."""
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(ship_transaction_log_to_ciam(log_snapshot))
    except RuntimeError:
        # No active event loop; keep local transaction_logs intact without blocking.
        pass
