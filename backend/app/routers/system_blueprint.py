"""
Admin-Only In-App System Blueprint Router (Enterprise CIAM Specification v2.16.0, Section I).
Serves Docs-as-Code markdown files from `docs/blueprint/` strictly to Admin / Auditor roles.
"""

from datetime import datetime
import os
from pathlib import Path
from typing import Annotated, Any, Dict, List
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.dependencies import get_current_user
from app.models.user import User
from app.services.ciam_config_service import CIAM_FRAMEWORK_VERSION
from app.services.log_service import record_transaction_log
from app.utils.bot_defense import extract_client_ip

BKK_TZ = ZoneInfo("Asia/Bangkok")

router = APIRouter(tags=["System Blueprint (Admin)"])

BLUEPRINT_FILES: List[tuple[str, str, str]] = [
    ("01-architecture", "01-architecture.md", "01. สถาปัตยกรรมระบบ (Architecture)"),
    ("02-business-flows", "02-business-flows.md", "02. โฟลว์ธุรกิจและความปลอดภัย (Business Flows)"),
    ("03-functions-catalog", "03-functions-catalog.md", "03. สารบัญฟังก์ชันและบริการ (Functions Catalog)"),
    ("04-data-and-api", "04-data-and-api.md", "04. โครงสร้างข้อมูลและสิทธิ์ (Data & API Matrix)"),
    ("05-decisions-and-gotchas", "05-decisions-and-gotchas.md", "05. ข้อตกลงและข้อควรระวัง (Decisions & Gotchas)"),
]


def _require_blueprint_admin(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Enforce strict Admin / Super_Admin / Auditor RBAC for System Blueprint access."""
    username_ok = bool(current_user.username and current_user.username.strip().lower() == "admin")
    group_name = (current_user.group.name.strip().lower() if current_user.group and current_user.group.name else "")
    group_ok = group_name in ("admin", "super_admin", "super admin", "auditor")
    if not (username_ok or group_ok):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="System Blueprint access is restricted to Administrator and Auditor roles only.",
        )
    return current_user


def _resolve_blueprint_dir() -> Path:
    """Locate docs/blueprint directory across local development and Docker container mounts."""
    candidates: List[Path] = []
    env_dir = os.getenv("IRM_BLUEPRINT_DIR")
    if env_dir:
        candidates.append(Path(env_dir))
    candidates.append(Path("/app/docs/blueprint"))
    candidates.append(Path(__file__).resolve().parents[3] / "docs" / "blueprint")
    candidates.append(Path.cwd() / "docs" / "blueprint")

    for cand in candidates:
        if cand.is_dir():
            return cand
    return candidates[0]


def _load_blueprint_sections() -> Dict[str, Any]:
    bp_dir = _resolve_blueprint_dir()
    sections: List[Dict[str, Any]] = []
    latest_mtime: float = 0.0

    for sec_id, filename, fallback_title in BLUEPRINT_FILES:
        file_path = bp_dir / filename
        if not file_path.is_file():
            continue
        content = file_path.read_text(encoding="utf-8")
        stat = file_path.stat()
        mtime = stat.st_mtime
        if mtime > latest_mtime:
            latest_mtime = mtime

        first_heading = fallback_title
        for line in content.splitlines():
            stripped = line.strip()
            if stripped.startswith("# "):
                first_heading = stripped[2:].strip()
                break

        updated_iso = datetime.fromtimestamp(mtime, tz=BKK_TZ).isoformat()
        sections.append({
            "id": sec_id,
            "filename": filename,
            "title": first_heading,
            "content": content,
            "updated_at": updated_iso,
            "has_mermaid": "```mermaid" in content,
            "line_count": len(content.splitlines()),
        })

    if not sections:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"System Blueprint files not found in '{bp_dir}'.",
        )

    last_updated_iso = (
        datetime.fromtimestamp(latest_mtime, tz=BKK_TZ).isoformat()
        if latest_mtime
        else datetime.now(BKK_TZ).isoformat()
    )

    return {
        "status": "success",
        "app_code": "IRM",
        "framework_version": CIAM_FRAMEWORK_VERSION,
        "last_updated_at": last_updated_iso,
        "sections": sections,
    }


@router.get("/api/v1/system/blueprint")
@router.get("/api/system/blueprint", include_in_schema=False)
async def get_system_blueprint(
    request: Request,
    current_user: Annotated[User, Depends(_require_blueprint_admin)],
):
    """Return Docs-as-Code System Blueprint markdown sections (Admin/Auditor only)."""
    client_ip = extract_client_ip(request)
    payload = _load_blueprint_sections()

    await record_transaction_log(
        category="system_setting",
        action="VIEW_SYSTEM_BLUEPRINT",
        status="success",
        message=f"ผู้ดูแลระบบ '{current_user.username}' เปิดดูเอกสาร System Blueprint (Docs-as-Code)",
        details={"username": current_user.username, "sections_count": len(payload["sections"]), "ip": client_ip},
        triggered_by=f"user:{current_user.username}",
        ip_address=client_ip,
    )
    return payload


@router.get("/api/v1/system/blueprint/export")
@router.get("/api/system/blueprint/export", include_in_schema=False)
async def export_system_blueprint(
    request: Request,
    current_user: Annotated[User, Depends(_require_blueprint_admin)],
):
    """Export combined System Blueprint Markdown document for ISO 27001 audit (Admin/Auditor only)."""
    client_ip = extract_client_ip(request)
    payload = _load_blueprint_sections()
    now_bkk = datetime.now(BKK_TZ)
    date_tag = now_bkk.strftime("%Y%m%d")
    filename = f"IRM_SYSTEM_BLUEPRINT_{date_tag}.md"

    header = (
        f"# IRM System Blueprint — Enterprise Docs-as-Code Export\n\n"
        f"- **Application:** IRM (Incoming Raw Material Management System)\n"
        f"- **CIAM Framework Version:** `{CIAM_FRAMEWORK_VERSION}`\n"
        f"- **Exported At:** `{now_bkk.strftime('%d/%m/%Y %H:%M:%S %z')}`\n"
        f"- **Exported By:** `{current_user.username}`\n\n---\n\n"
    )
    body = "\n\n---\n\n".join(sec["content"].strip() for sec in payload["sections"])
    full_markdown = header + body + "\n"

    await record_transaction_log(
        category="system_setting",
        action="EXPORT_SYSTEM_BLUEPRINT",
        status="success",
        message=f"ผู้ดูแลระบบ '{current_user.username}' ส่งออกเอกสาร System Blueprint ({filename})",
        details={"username": current_user.username, "filename": filename, "ip": client_ip},
        triggered_by=f"user:{current_user.username}",
        ip_address=client_ip,
    )

    return Response(
        content=full_markdown,
        media_type="text/markdown; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
        },
    )
