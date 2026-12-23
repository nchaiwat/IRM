"""
Log Service — Asynchronous logging of background tasks, syncs, emails, QMS webhooks, and system operations.
"""

from datetime import datetime, timezone
import json
import logging
from typing import Any
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import AsyncSessionLocal
from app.models.transaction_log import TransactionLog
from app.services.ciam_log_shipper import schedule_ciam_log_ship
from app.services.event_taxonomy import resolve_event_metadata, should_ship_to_ciam
from app.utils.request_context import current_request_ip

logger = logging.getLogger(__name__)
SYSTEM_IP_LABEL = "127.0.0.1 (SYSTEM)"


def _extract_actor_username(triggered_by: str) -> str:
    raw = (triggered_by or "system").strip()
    if raw.startswith("user:"):
        return raw[5:].strip() or "system"
    return raw[:100]


def _extract_target_username(details: Any) -> str | None:
    if isinstance(details, dict):
        for key in ("username", "target_username", "new_username"):
            val = details.get(key)
            if val and str(val).strip():
                return str(val).strip()[:100]
    return None


def _resolve_log_ip(ip_address: str | None, details: Any) -> str:
    """Resolve mandatory non-empty IP address (explicit arg -> details -> Request ContextVar -> SYSTEM)."""
    if ip_address and str(ip_address).strip():
        candidate = str(ip_address).split(",")[0].strip()
        if candidate and candidate.lower() != "unknown":
            return candidate[:50]

    if isinstance(details, dict):
        for key in ("ip", "client_ip"):
            val = details.get(key)
            if val and str(val).strip():
                candidate = str(val).split(",")[0].strip()
                if candidate and candidate.lower() != "unknown":
                    return candidate[:50]

    ctx_ip = current_request_ip.get()
    if ctx_ip and ctx_ip.strip() and ctx_ip.strip().lower() != "unknown":
        return ctx_ip.strip()[:50]

    return SYSTEM_IP_LABEL


async def record_transaction_log(
    category: str,
    action: str,
    status: str,
    message: str,
    details: Any = None,
    records_count: int = 0,
    duration_ms: int = 0,
    triggered_by: str = "system_cron",
    db: AsyncSession | None = None,
    ip_address: str | None = None,
    event_id: int | None = None,
    severity: str | None = None,
    ship_to_ciam: bool = True,
) -> TransactionLog | None:
    """
    Records a new transaction log entry into the database with Windows-aligned Event ID & Severity.
    Optionally ships security/governance events non-blockingly to Central IAM (/api/v1/logs/ingest).
    """
    resolved_ip = _resolve_log_ip(ip_address, details)
    resolved_event_id, resolved_action_type, resolved_severity = resolve_event_metadata(
        category=category,
        action=action,
        status=status,
        explicit_event_id=event_id,
        explicit_severity=severity,
        details=details,
    )

    details_str = None
    if details is not None:
        if isinstance(details, (dict, list)):
            try:
                details_str = json.dumps(details, ensure_ascii=False, indent=2, default=str)
            except Exception:
                details_str = str(details)
        else:
            details_str = str(details)

    log_entry = TransactionLog(
        category=category,
        action=action,
        status=status,
        ip_address=resolved_ip,
        event_id=resolved_event_id,
        severity=resolved_severity,
        message=message[:500],
        details=details_str,
        records_count=records_count,
        duration_ms=duration_ms,
        triggered_by=triggered_by,
    )

    try:
        async with AsyncSessionLocal() as session:
            session.add(log_entry)
            await session.commit()
            await session.refresh(log_entry)

        if ship_to_ciam and should_ship_to_ciam(category, action, resolved_event_id, status):
            occurred_iso = (
                log_entry.created_at.isoformat()
                if log_entry.created_at
                else datetime.now(timezone.utc).isoformat()
            )
            status_norm = (status or "INFO").strip().upper()
            if status_norm not in ("SUCCESS", "FAILED", "WARNING", "INFO", "ERROR"):
                status_norm = "INFO"
            schedule_ciam_log_ship(
                {
                    "id": log_entry.id,
                    "event_id": resolved_event_id,
                    "action_type": resolved_action_type,
                    "severity": resolved_severity,
                    "actor_username": _extract_actor_username(triggered_by),
                    "target_username": _extract_target_username(details),
                    "status_upper": status_norm,
                    "message": message[:500],
                    "ip_address": resolved_ip,
                    "occurred_at": occurred_iso,
                    "details": details if details is not None else details_str,
                }
            )
        return log_entry
    except Exception as e:
        logger.error(f"Failed to write transaction log: {e}", exc_info=True)
        return None
