"""
Log Service — Asynchronous logging of background tasks, syncs, emails, QMS webhooks, and system operations.
"""

import json
import logging
from typing import Any
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import AsyncSessionLocal
from app.models.transaction_log import TransactionLog
from app.utils.request_context import current_request_ip

logger = logging.getLogger(__name__)
SYSTEM_IP_LABEL = "127.0.0.1 (SYSTEM)"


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
) -> TransactionLog | None:
    """
    Records a new transaction log entry into the database.
    Can be used with an existing session or will spawn a standalone session.
    """
    resolved_ip = _resolve_log_ip(ip_address, details)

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
        return log_entry
    except Exception as e:
        logger.error(f"Failed to write transaction log: {e}", exc_info=True)
        return None
