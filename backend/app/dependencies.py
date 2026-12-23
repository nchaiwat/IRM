"""
FastAPI Dependencies — Auth, DB, and Authorization checks.
"""

from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.auth_matrix import AuthMatrix
from app.models.user import User
from app.services.ciam_config_service import get_ciam_settings
from app.services.log_service import record_transaction_log
from app.services.session_activity_service import check_and_slide_session
from app.utils.security import decode_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


async def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    """Validate JWT token and return the current User model."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid credentials or token expired",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    payload = decode_token(token)
    if payload is None or payload.get("type") != "access":
        raise credentials_exception
    
    username: str = payload.get("sub")
    if username is None:
        raise credentials_exception
    
    result = await db.execute(select(User).where(User.username == username, User.is_active == True))
    user = result.scalar_one_or_none()
    
    if user is None:
        raise credentials_exception

    # Enforce server-side Idle Session Timeout & Session Revocation (CIAM Spec v2.15.0, Section H)
    cfg = await get_ciam_settings(db)
    idle_minutes = int(cfg.get("ciam_idle_timeout_minutes", 30))
    ok, reason = await check_and_slide_session(user.username, payload.get("iat"), idle_minutes)
    if not ok:
        if reason == "idle_timeout":
            await record_transaction_log(
                category="ciam_sso",
                action="session_idle_timeout",
                status="info",
                message=f"ระบบตัดเซสชันและออกจากระบบอัตโนมัติเนื่องจากไม่มีการใช้งานเกิน {idle_minutes} นาที (Idle Timeout)",
                details={"idle_minutes": idle_minutes, "user": user.username},
                triggered_by="system:idle_timeout",
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"เซสชันหมดอายุเนื่องจากไม่มีการใช้งานเกิน {idle_minutes} นาที (Idle Timeout กรุณาเข้าสู่ระบบใหม่)",
                headers={"WWW-Authenticate": "Bearer", "X-Session-Expired": "idle_timeout"},
            )
        raise credentials_exception
    
    return user


def _is_admin_user(user: User) -> bool:
    group_name = (user.group.name or "").strip().lower() if user.group else ""
    return bool(
        (user.username and user.username.strip().lower() == "admin")
        or group_name in ("admin", "super_admin", "super admin")
    )


def require_strict_admin(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """
    Strict Admin-Only guard (Enterprise CIAM v2.20.0, Section 17.1).
    Allows ONLY SUPER_ADMIN and ADMIN roles; denies AUDITOR, IT_HELPDESK, and regular users with HTTP 403.
    """
    if not _is_admin_user(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="System Settings access is strictly restricted to SUPER_ADMIN and ADMIN roles only.",
        )
    return current_user


def _is_auditor_user(user: User) -> bool:
    return bool(user.group and (user.group.name or "").strip().lower() == "auditor")


def _matrix_has_action(matrix: AuthMatrix, action: str) -> bool:
    if action == "view":
        return bool(matrix.can_view)
    if action == "create":
        return bool(matrix.can_create)
    if action == "edit":
        return bool(matrix.can_edit)
    if action == "delete":
        return bool(matrix.can_delete)
    return False


def require_permission(menu_path: str, action: str = "view"):
    """
    Dependency factory to check if the current user has permission for a specific menu and action.
    Action can be: 'view', 'create', 'edit', 'delete'.
    Enforces Read-Only restriction for Auditor role (OWASP API5:2023)
    and Strict Admin-Only restriction for /admin/settings (CIAM v2.20.0 Section 17.1).
    """
    async def permission_checker(
        current_user: Annotated[User, Depends(get_current_user)],
        db: Annotated[AsyncSession, Depends(get_db)],
    ) -> User:
        # Admin bypass if user is 'admin' or belongs to 'Admin'/'Super Admin' group
        if _is_admin_user(current_user):
            return current_user

        if menu_path == "/admin/settings":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="System Settings access is strictly restricted to SUPER_ADMIN and ADMIN roles only.",
            )

        if _is_auditor_user(current_user) and action in ("create", "edit", "delete"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Auditor role is strictly read-only",
            )

        if not current_user.group_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User has no assigned group",
            )

        # Find menu by path and check auth_matrix
        from app.models.menu import Menu
        stmt = (
            select(AuthMatrix)
            .join(Menu, AuthMatrix.menu_id == Menu.id)
            .where(
                AuthMatrix.group_id == current_user.group_id,
                Menu.path == menu_path,
            )
        )
        result = await db.execute(stmt)
        matrix = result.scalar_one_or_none()

        if not matrix:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied for route {menu_path}",
            )

        if not _matrix_has_action(matrix, action):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permission '{action}' denied for route {menu_path}",
            )

        return current_user

    return permission_checker


def require_any_permission(checks: list[tuple[str, str]]):
    """
    Dependency factory allowing access if the current user satisfies ANY (menu_path, action) check.
    Enforces Read-Only restriction for Auditor role on write actions.
    """
    async def any_permission_checker(
        current_user: Annotated[User, Depends(get_current_user)],
        db: Annotated[AsyncSession, Depends(get_db)],
    ) -> User:
        if _is_admin_user(current_user):
            return current_user

        effective_checks = [(path, act) for path, act in checks if path != "/admin/settings"]
        if not effective_checks:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="System Settings access is strictly restricted to SUPER_ADMIN and ADMIN roles only.",
            )

        if _is_auditor_user(current_user):
            effective_checks = [(path, act) for path, act in effective_checks if act == "view"]
            if not effective_checks:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Auditor role is strictly read-only",
                )

        if not current_user.group_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User has no assigned group",
            )

        from app.models.menu import Menu
        menu_paths = list({path for path, _ in effective_checks})
        stmt = (
            select(Menu.path, AuthMatrix)
            .join(Menu, AuthMatrix.menu_id == Menu.id)
            .where(
                AuthMatrix.group_id == current_user.group_id,
                Menu.path.in_(menu_paths),
            )
        )
        rows = (await db.execute(stmt)).all()
        matrix_by_path = {path: matrix for path, matrix in rows}

        for menu_path, action in effective_checks:
            matrix = matrix_by_path.get(menu_path)
            if matrix and _matrix_has_action(matrix, action):
                return current_user

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied for requested resource",
        )

    return any_permission_checker


def get_effective_user_allowed_groups(user: User) -> str:
    """
    Compute effective allowed item groups for a user based on Group and User settings.
    - Admin always gets "*"
    - If user belongs to a group with specific restrictions (e.g. "HW"), the group restriction applies!
    - If user has "*" or empty or None, inherit the Group restriction!
    """
    if (user.username and user.username.lower() == "admin") or (
        user.group and user.group.name.lower() == "admin"
    ):
        return "*"

    group_allowed = (user.group.allowed_item_groups or "").strip() if user.group else ""
    user_allowed = (user.allowed_item_groups or "").strip()

    # 1. If Group has specific restriction (e.g. "HW", "HW, RM-กระจก")
    if group_allowed and group_allowed != "*":
        # If user also has specific restriction (not empty and not "*")
        if user_allowed and user_allowed != "*":
            return user_allowed
        # User has "*" or empty -> Strictly inherit Group restriction!
        return group_allowed

    # 2. Group allows "*" or user has no group
    if user_allowed:
        return user_allowed
    return "*"


def is_user_allowed_group(user_allowed: str | None, target_group: str | None) -> bool:
    """Helper to check if user has permission for a specific item group."""
    if not user_allowed or user_allowed.strip() == "*":
        return True

    allowed_list = [g.strip().lower() for g in user_allowed.split(",") if g.strip()]
    if "*" in allowed_list:
        return True

    if not target_group:
        return False

    t = target_group.strip().lower()

    # 1. Exact match
    if t in allowed_list:
        return True

    # 2. Sub-group or prefix match
    for a in allowed_list:
        if t.startswith(f"{a}-") or t.startswith(f"{a} ") or t.startswith(f"{a}/"):
            return True
        # SAP code mapping
        if a == "hw" and t in ["113", "hw-"]:
            return True
        if a in ["fg-upvc", "upvc"] and t in ["115", "upvc-"]:
            return True

    return False
