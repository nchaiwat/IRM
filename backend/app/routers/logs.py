"""
Logs Router — Transaction Log viewer, audit trail, stats, QMS JSON webhook integration, and retention.
"""

import csv
from datetime import datetime, timezone, timedelta
import io
import json
from typing import Annotated, Any, Optional
import time
import httpx
from pydantic import BaseModel
from fastapi import APIRouter, Depends, Query, HTTPException, Response, status
from sqlalchemy import select, func, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user, require_permission
from app.models.po import POItem, POHeader
from app.models.system_setting import SystemSetting
from app.models.transaction_log import TransactionLog
from app.models.user import User
from app.services.ciam_config_service import CIAM_FRAMEWORK_VERSION
from app.services.event_taxonomy import redact_sensitive_data, resolve_event_metadata
from app.services.log_service import record_transaction_log
from app.utils.url_guard import validate_outbound_url

router = APIRouter(prefix="/api/logs", tags=["Transaction Logs"])


class LogItemResponse(BaseModel):
    id: int
    category: str
    action: str
    status: str
    ip_address: str = "127.0.0.1 (SYSTEM)"
    event_id: Optional[int] = None
    severity: str = "INFO"
    message: str
    details: Optional[str] = None
    records_count: int
    duration_ms: int
    triggered_by: str
    created_at: datetime

    class Config:
        from_attributes = True


class LogsListResponse(BaseModel):
    items: list[LogItemResponse]
    total: int
    page: int
    page_size: int
    categories: list[str]


class LogSummaryStats(BaseModel):
    total_logs: int
    sap_sync_count: int
    email_sent_count: int
    qms_export_count: int
    portal_submits_count: int
    errors_count: int


async def _apply_log_filters(
    query,
    db: AsyncSession,
    category: Optional[str] = None,
    status_filter: Optional[str] = None,
    event_id: Optional[int] = None,
    severity: Optional[str] = None,
    search: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
):
    if category and category != "all":
        if category == "supplier_email":
            query = query.where(TransactionLog.category.in_(["supplier_email", "pu_remind_email"]))
        else:
            query = query.where(TransactionLog.category == category)

    if status_filter and status_filter != "all":
        query = query.where(func.lower(TransactionLog.status) == status_filter.lower())

    if event_id is not None:
        query = query.where(TransactionLog.event_id == event_id)

    if severity and severity.lower() != "all":
        query = query.where(func.upper(TransactionLog.severity) == severity.strip().upper())

    if search:
        s = f"%{search.strip()}%"
        query = query.where(
            (TransactionLog.message.ilike(s))
            | (TransactionLog.action.ilike(s))
            | (TransactionLog.triggered_by.ilike(s))
            | (TransactionLog.ip_address.ilike(s))
            | (TransactionLog.details.ilike(s))
        )

    if date_from:
        try:
            d_from = datetime.fromisoformat(date_from)
            query = query.where(TransactionLog.created_at >= d_from)
        except Exception:
            pass
    else:
        # Default display filter according to log_retention_days (Default: 15 days)
        try:
            stmt_ret = select(SystemSetting.value).where(SystemSetting.key == "log_retention_days")
            ret_val = (await db.execute(stmt_ret)).scalar_one_or_none()
            ret_days = int(ret_val) if ret_val else 15
        except Exception:
            ret_days = 15
        default_from = datetime.now(timezone.utc) - timedelta(days=ret_days)
        query = query.where(TransactionLog.created_at >= default_from)

    if date_to:
        try:
            d_to = datetime.fromisoformat(date_to) + timedelta(days=1)
            query = query.where(TransactionLog.created_at < d_to)
        except Exception:
            pass

    return query


def _safe_cef_value(val: Any) -> str:
    text = str(val or "")
    return text.replace("\\", "\\\\").replace("=", "\\=").replace("\r", " ").replace("\n", " ")


def _safe_cef_header(val: Any) -> str:
    text = str(val or "")
    return text.replace("\\", "\\\\").replace("|", "\\|").replace("\r", " ").replace("\n", " ")


def _cef_severity_level(severity: str) -> int:
    mapping = {"INFO": 1, "LOW": 3, "MEDIUM": 5, "HIGH": 7, "CRITICAL": 10}
    return mapping.get((severity or "INFO").upper(), 1)


def _parse_details_safe(details_raw: Optional[str]) -> Any:
    if not details_raw:
        return {}
    try:
        return redact_sensitive_data(json.loads(details_raw))
    except Exception:
        return {"raw": details_raw}


@router.get("", response_model=LogsListResponse)
async def list_transaction_logs(
    current_user: Annotated[User, Depends(require_permission("/admin/logs", "view"))],
    db: Annotated[AsyncSession, Depends(get_db)],
    category: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    event_id: Optional[int] = Query(None, description="Filter by Windows-aligned numeric Event ID"),
    severity: Optional[str] = Query(None, description="Filter by severity: INFO, LOW, MEDIUM, HIGH, CRITICAL"),
    search: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
):
    """
    List transaction logs with robust filtering (category, status, event_id, severity, keyword, date range) and pagination.
    """
    query = await _apply_log_filters(
        select(TransactionLog),
        db,
        category=category,
        status_filter=status_filter,
        event_id=event_id,
        severity=severity,
        search=search,
        date_from=date_from,
        date_to=date_to,
    )

    # Count total matching
    count_query = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_query)).scalar() or 0

    # Fetch page
    offset = (page - 1) * page_size
    stmt = query.order_by(desc(TransactionLog.created_at)).offset(offset).limit(page_size)
    items = (await db.execute(stmt)).scalars().all()

    # Backfill resolved event_id in response for legacy rows without DB mutation
    serialized_items: list[LogItemResponse] = []
    for it in items:
        item_resp = LogItemResponse.model_validate(it)
        if item_resp.event_id is None:
            resolved_id, _, resolved_sev = resolve_event_metadata(it.category, it.action, it.status)
            item_resp.event_id = resolved_id
            if not item_resp.severity:
                item_resp.severity = resolved_sev
        serialized_items.append(item_resp)

    # Distinct categories in system
    cats_stmt = select(TransactionLog.category).distinct()
    categories = list((await db.execute(cats_stmt)).scalars().all())

    return LogsListResponse(
        items=serialized_items,
        total=total,
        page=page,
        page_size=page_size,
        categories=categories,
    )


@router.get("/summary", response_model=LogSummaryStats)
async def get_log_summary_stats(
    current_user: Annotated[User, Depends(require_permission("/admin/logs", "view"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """
    Quick dashboard summary for log statistics.
    """
    total_logs = (await db.execute(select(func.count(TransactionLog.id)))).scalar() or 0
    sap_sync = (await db.execute(select(func.count(TransactionLog.id)).where(TransactionLog.category == "sap_sync"))).scalar() or 0
    email_count = (
        await db.execute(
            select(func.count(TransactionLog.id)).where(
                TransactionLog.category.in_(["supplier_email", "pu_remind_email"])
            )
        )
    ).scalar() or 0
    qms_count = (await db.execute(select(func.count(TransactionLog.id)).where(TransactionLog.category == "qms_export"))).scalar() or 0
    portal_count = (await db.execute(select(func.count(TransactionLog.id)).where(TransactionLog.category == "supplier_portal"))).scalar() or 0
    errors = (
        await db.execute(
            select(func.count(TransactionLog.id)).where(
                func.lower(TransactionLog.status).in_(["failed", "error"])
            )
        )
    ).scalar() or 0

    return LogSummaryStats(
        total_logs=total_logs,
        sap_sync_count=sap_sync,
        email_sent_count=email_count,
        qms_export_count=qms_count,
        portal_submits_count=portal_count,
        errors_count=errors,
    )


@router.get("/export")
async def export_transaction_logs(
    current_user: Annotated[User, Depends(require_permission("/admin/logs", "view"))],
    db: Annotated[AsyncSession, Depends(get_db)],
    export_format: str = Query("csv", alias="format", description="Export format: csv, json, cef"),
    category: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    event_id: Optional[int] = Query(None, description="Filter by Windows-aligned numeric Event ID"),
    severity: Optional[str] = Query(None, description="Filter by severity: INFO, LOW, MEDIUM, HIGH, CRITICAL"),
    search: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    limit: int = Query(1000, ge=1, le=5000),
):
    """
    Export filtered transaction logs in CSV, Elastic Common Schema (ECS 8.11) JSON, or CEF format.
    Must stay declared BEFORE GET /api/logs/{log_id} for FastAPI route precedence.
    """
    fmt = (export_format or "csv").strip().lower()
    if fmt not in ("csv", "json", "cef"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported export format. Allowed formats: csv, json, cef",
        )

    query = await _apply_log_filters(
        select(TransactionLog),
        db,
        category=category,
        status_filter=status_filter,
        event_id=event_id,
        severity=severity,
        search=search,
        date_from=date_from,
        date_to=date_to,
    )
    rows = (await db.execute(query.order_by(desc(TransactionLog.created_at)).limit(limit))).scalars().all()

    now_tag = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")

    await record_transaction_log(
        category="system_audit",
        action="export_logs",
        status="success",
        message=f"ส่งออกประวัติ Transaction Logs รูปแบบ {fmt.upper()} จำนวน {len(rows)} รายการ",
        details={"format": fmt, "exported_count": len(rows), "category": category, "event_id": event_id, "severity": severity},
        records_count=len(rows),
        triggered_by=f"user:{current_user.username}",
        event_id=5602,
        severity="LOW",
    )

    if fmt == "csv":
        buf = io.StringIO()
        buf.write("\ufeff")
        writer = csv.writer(buf)
        writer.writerow([
            "ID", "Date Time", "Event ID", "Severity", "Category", "Action",
            "Status", "Client IP", "Message", "Records", "Duration(ms)", "Triggered By",
        ])
        for it in rows:
            ev_id, _, ev_sev = (
                (it.event_id, "", it.severity or "INFO")
                if it.event_id is not None
                else resolve_event_metadata(it.category, it.action, it.status)
            )
            writer.writerow([
                it.id,
                it.created_at.isoformat() if it.created_at else "",
                ev_id,
                ev_sev,
                it.category,
                it.action,
                it.status,
                it.ip_address or "127.0.0.1 (SYSTEM)",
                it.message,
                it.records_count,
                it.duration_ms,
                it.triggered_by,
            ])
        filename = f"IRM_Audit_Logs_{now_tag}.csv"
        return Response(
            content=buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    if fmt == "json":
        ecs_events = []
        for it in rows:
            ev_id, act_type, ev_sev = (
                (it.event_id, it.action, it.severity or "INFO")
                if it.event_id is not None
                else resolve_event_metadata(it.category, it.action, it.status)
            )
            ecs_events.append({
                "@timestamp": it.created_at.isoformat() if it.created_at else datetime.now(timezone.utc).isoformat(),
                "ecs": {"version": "8.11.0"},
                "service": {"name": "irm", "version": CIAM_FRAMEWORK_VERSION},
                "event": {
                    "id": f"irm-tx-{it.id}",
                    "code": str(ev_id),
                    "action": act_type,
                    "category": [it.category],
                    "outcome": "success" if (it.status or "").lower() == "success" else ("failure" if (it.status or "").lower() in ("failed", "error") else "unknown"),
                },
                "log": {"level": ev_sev.lower()},
                "source": {"ip": it.ip_address or "127.0.0.1 (SYSTEM)"},
                "user": {"name": it.triggered_by},
                "message": it.message,
                "irm": {
                    "records_count": it.records_count,
                    "duration_ms": it.duration_ms,
                    "details": _parse_details_safe(it.details),
                },
            })
        filename = f"IRM_Audit_Logs_ECS_{now_tag}.json"
        return Response(
            content=json.dumps(ecs_events, ensure_ascii=False, indent=2, default=str),
            media_type="application/json; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    # CEF format
    cef_lines = []
    for it in rows:
        ev_id, act_type, ev_sev = (
            (it.event_id, it.action, it.severity or "INFO")
            if it.event_id is not None
            else resolve_event_metadata(it.category, it.action, it.status)
        )
        rt_ms = int(it.created_at.timestamp() * 1000) if it.created_at else 0
        line = (
            f"CEF:0|WindowAsia|IRM|{CIAM_FRAMEWORK_VERSION}|"
            f"{_safe_cef_header(ev_id)}|{_safe_cef_header(act_type)}|{_cef_severity_level(ev_sev)}|"
            f"rt={rt_ms} src={_safe_cef_value(it.ip_address or '127.0.0.1')} "
            f"suser={_safe_cef_value(it.triggered_by)} cat={_safe_cef_value(it.category)} "
            f"outcome={_safe_cef_value(it.status)} msg={_safe_cef_value(it.message)}"
        )
        cef_lines.append(line)
    filename = f"IRM_Audit_Logs_{now_tag}.cef"
    return Response(
        content="\n".join(cef_lines) + ("\n" if cef_lines else ""),
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{log_id}", response_model=LogItemResponse)
async def get_single_log(
    log_id: int,
    current_user: Annotated[User, Depends(require_permission("/admin/logs", "view"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Get single transaction log detail."""
    stmt = select(TransactionLog).where(TransactionLog.id == log_id)
    log_entry = (await db.execute(stmt)).scalar_one_or_none()
    if not log_entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Log entry not found")
    resp = LogItemResponse.model_validate(log_entry)
    if resp.event_id is None:
        resolved_id, _, resolved_sev = resolve_event_metadata(log_entry.category, log_entry.action, log_entry.status)
        resp.event_id = resolved_id
        if not resp.severity:
            resp.severity = resolved_sev
    return resp


@router.post("/trigger-qms-export", deprecated=True)
async def trigger_qms_export(
    current_user: Annotated[User, Depends(require_permission("/admin/logs", "edit"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """
    Exports latest open POs & delivery schedules as JSON to QMS Webhook/Endpoint and records in Transaction Log.
    """
    start_time = time.time()
    
    # 1. Fetch QMS Endpoint settings
    settings_rows = (await db.execute(select(SystemSetting).where(SystemSetting.category == "qms"))).scalars().all()
    s_map = {s.key: s.value for s in settings_rows}
    qms_webhook_url = s_map.get("qms_webhook_url") or "http://qms-api.internal/api/irm/receive-schedule"
    qms_api_key = s_map.get("qms_api_key") or ""

    # 2. Build JSON Payload from active PO items
    stmt = (
        select(POItem, POHeader)
        .join(POHeader, POItem.po_header_id == POHeader.id)
        .where(POHeader.status == "O", POItem.status != "closed")
        .order_by(POHeader.po_number.desc())
    )
    rows = (await db.execute(stmt)).all()

    payload_items = []
    for item, header in rows:
        subs = []
        if item.sub_items:
            for sub in item.sub_items:
                subs.append({
                    "estimate_date": sub.estimate_date.isoformat() if sub.estimate_date else None,
                    "quantity": sub.quantity,
                })

        payload_items.append({
            "po_number": header.po_number,
            "po_date": header.po_date.isoformat() if header.po_date else None,
            "supplier_code": header.supplier_code,
            "supplier_name": header.supplier_name,
            "item_code": item.item_code,
            "item_name": item.item_name,
            "remaining_qty": item.remaining_qty,
            "unit": item.unit,
            "estimate_date": item.estimate_date.isoformat() if item.estimate_date else None,
            "estimate_qty": item.estimate_qty,
            "status": item.status,
            "sub_items": subs,
        })

    full_payload = {
        "source": "IRM_SYSTEM",
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "exported_by": current_user.username,
        "total_items": len(payload_items),
        "items": payload_items,
    }

    # 3. Post to QMS or simulate dispatch
    qms_response_status = "simulated_success"
    http_code = 200
    response_body = {"status": "success", "message": f"Simulated QMS ingestion of {len(payload_items)} items"}

    if qms_webhook_url.startswith("http://") or qms_webhook_url.startswith("https://"):
        try:
            validated_qms_url = validate_outbound_url(qms_webhook_url, allow_private_intranet=True)
            async with httpx.AsyncClient(timeout=10.0, follow_redirects=False) as client:
                headers = {"Content-Type": "application/json"}
                if qms_api_key:
                    headers["X-API-KEY"] = qms_api_key
                res = await client.post(validated_qms_url, json=full_payload, headers=headers)
                http_code = res.status_code
                try:
                    response_body = res.json()
                except Exception:
                    response_body = res.text[:500]
                qms_response_status = "success" if res.status_code in (200, 201) else "failed"
        except Exception as ex:
            qms_response_status = "failed"
            http_code = 500
            response_body = {"error": str(ex)}

    duration_ms = int((time.time() - start_time) * 1000)

    # 4. Record Transaction Log
    log_detail = {
        "target_endpoint": qms_webhook_url,
        "http_status_code": http_code,
        "response": response_body,
        "payload_sample": payload_items[:5],  # First 5 items preview
        "total_items_in_payload": len(payload_items),
    }

    await record_transaction_log(
        category="qms_export",
        action="push_qms_json",
        status="success" if qms_response_status in ("success", "simulated_success") else "failed",
        message=f"ส่งข้อมูล JSON ให้ระบบ QMS จำนวน {len(payload_items)} รายการ (HTTP {http_code})",
        details=log_detail,
        records_count=len(payload_items),
        duration_ms=duration_ms,
        triggered_by=f"user:{current_user.username}",
        db=db,
    )

    return {
        "status": qms_response_status,
        "http_code": http_code,
        "total_items": len(payload_items),
        "endpoint": qms_webhook_url,
        "response": response_body,
        "duration_ms": duration_ms,
    }
