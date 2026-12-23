"""
Auth Router — Login, Token Refresh, and Me endpoints.
"""

from datetime import datetime, timedelta, timezone
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response, status
from jose import jwt
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.dependencies import _is_admin_user, get_current_user, get_effective_user_allowed_groups
from app.models.auth_matrix import AuthMatrix
from app.models.group import Group
from app.models.menu import Menu
from app.models.transaction_log import TransactionLog
from app.models.user import User
from app.schemas.auth import (
    ChangeLocalPasswordRequest,
    LoginRequest,
    PermissionItem,
    RefreshTokenRequest,
    TokenResponse,
    UserMeResponse,
)
from app.services.ad_service import get_ad_settings, verify_ad_credentials
from app.services.ciam_config_service import get_ciam_settings
from app.services.log_service import record_transaction_log
from app.services.session_activity_service import check_and_slide_session, revoke_user_sessions, touch_session_activity
from app.utils.bot_defense import (
    auth_aux_rate_limiter,
    create_login_challenge,
    enforce_rate_limit,
    extract_client_ip,
    spoke_rate_limiter,
    verify_login_challenge,
)
from app.utils.password_policy import is_password_expired, validate_password_complexity
from app.utils.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
auth_v1_router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


@router.get("/login-challenge")
@auth_v1_router.get("/login-challenge")
async def get_login_challenge(response: Response):
    """Issue a server-signed HMAC challenge for clock-skew-proof Layer 3 Bot Timing Guard (CIAM v2.16.0)."""
    response.headers["Cache-Control"] = "no-store"
    return create_login_challenge(get_settings().JWT_SECRET_KEY)


@router.post("/login", response_model=TokenResponse)
async def login(
    req: LoginRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Authenticate user with username and password, supporting Active Directory and Local passwords with 3-Layer In-App Bot Defense."""
    client_ip = extract_client_ip(request)
    username_clean = req.username.strip()

    # ──────────────────────────────────────────────────────────────────────────
    # Layer 1: In-App Sliding-Window Rate Limiting (10 req / 60s per client IP)
    # ──────────────────────────────────────────────────────────────────────────
    allowed, retry_after = spoke_rate_limiter.is_allowed(client_ip)
    if not allowed:
        await record_transaction_log(
            category="user_auth",
            action="ip_rate_limited",
            status="warning",
            message=f"คำขอเข้าสู่ระบบถี่เกินกำหนด (Rate Limit Exceeded) กรุณารอ {retry_after} วินาที จาก IP: {client_ip}",
            details={"ip": client_ip, "retry_after": retry_after, "username": username_clean},
            triggered_by=f"ip:{client_ip}",
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"คำขอเข้าสู่ระบบถี่เกินกำหนด กรุณารอ {retry_after} วินาที แล้วลองใหม่อีกครั้ง",
            headers={"Retry-After": str(retry_after)},
        )

    # ──────────────────────────────────────────────────────────────────────────
    # Layer 2: Decoy Honeypot Trap (corporate_fax / security_honey)
    # ──────────────────────────────────────────────────────────────────────────
    if req.corporate_fax or req.security_honey:
        await record_transaction_log(
            category="user_auth",
            action="bot_honeypot_detected",
            status="failed",
            message=f"ตรวจพบบอทผ่าน Honeypot Trap (corporate_fax / security_honey) จาก IP: {client_ip}",
            details={
                "ip": client_ip,
                "corporate_fax": req.corporate_fax,
                "security_honey": req.security_honey,
                "username": username_clean,
            },
            triggered_by=f"ip:{client_ip}",
        )
        # Silent rejection as per spec F.3
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )

    # ──────────────────────────────────────────────────────────────────────────
    # Layer 3: Clock-Skew-Proof Submission Velocity & Timing Guard (CIAM v2.16.0)
    # ──────────────────────────────────────────────────────────────────────────
    if req.login_challenge:
        ok, delta_ms, challenge_reason = verify_login_challenge(
            req.login_challenge,
            get_settings().JWT_SECRET_KEY,
            min_elapsed_ms=350,
        )
        if not ok:
            await record_transaction_log(
                category="user_auth",
                action="bot_timing_violation",
                status="failed",
                message=f"ตรวจพบความผิดปกติของการส่งฟอร์ม ({challenge_reason}, {delta_ms}ms) จาก IP: {client_ip}",
                details={"ip": client_ip, "delta_ms": delta_ms, "reason": challenge_reason, "username": username_clean},
                triggered_by=f"ip:{client_ip}",
                ip_address=client_ip,
            )
            headers = (
                {"X-Challenge-Expired": "1"}
                if challenge_reason in ("EXPIRED_CHALLENGE", "INVALID_SIGNATURE")
                else None
            )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="ตรวจพบความผิดปกติของการส่งฟอร์ม กรุณาลองใหม่อีกครั้ง",
                headers=headers,
            )
    elif req.client_elapsed_ms is not None and req.client_elapsed_ms < 350:
        await record_transaction_log(
            category="user_auth",
            action="bot_timing_violation",
            status="failed",
            message=f"ตรวจพบความเร็วการส่งข้อมูลผิดปกติของระบบอัตโนมัติ ({req.client_elapsed_ms}ms < 350ms) จาก IP: {client_ip}",
            details={"ip": client_ip, "client_elapsed_ms": req.client_elapsed_ms, "username": username_clean},
            triggered_by=f"ip:{client_ip}",
            ip_address=client_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="ตรวจพบความเร็วการส่งข้อมูลผิดปกติของระบบอัตโนมัติ (Automated submission rejected)",
        )

    stmt = select(User).where(func.lower(User.username) == username_clean.lower())

    try:
        result = await db.execute(stmt)
        user = result.scalar_one_or_none()
    except Exception as db_err:
        print(f"❌ DB Query Error during login for '{username_clean}': {db_err}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )

    if not user:
        # Check if AD authentication is available and enabled for auto-provisioning
        ad_cfg = await get_ad_settings(db)
        if ad_cfg.get("ad_enabled") and ad_cfg.get("ad_gateway_url"):
            ad_success, ad_message, raw_resp = await verify_ad_credentials(
                db=db,
                username=username_clean,
                password=req.password,
            )
            if ad_success:
                target_grp_stmt = select(Group).where(Group.name == "PU User")
                default_grp = (await db.execute(target_grp_stmt)).scalar_one_or_none()

                user_name = ""
                user_email = ""
                user_dept = ""
                if isinstance(raw_resp, dict):
                    user_name = raw_resp.get("name") or raw_resp.get("full_name") or ""
                    user_email = raw_resp.get("email") or ""
                    user_dept = raw_resp.get("department") or ""

                user = User(
                    username=username_clean,
                    password_hash=hash_password("AD_MANAGED_ACCOUNT"),
                    full_name=user_name or username_clean,
                    email=user_email or f"{username_clean.lower()}@windowasia.com",
                    department=user_dept or "Purchasing",
                    group_id=default_grp.id if default_grp else None,
                    use_ad_auth=True,
                    is_active=True,
                )
                db.add(user)
                await db.commit()
                await db.refresh(user)

                try:
                    await record_transaction_log(
                        category="user_auth",
                        action="auto_provision_ad_user",
                        status="success",
                        message=f"สร้างบัญชีผู้ใช้ใหม่อัตโนมัติจาก Active Directory (AD): '{username_clean}'",
                        details={"username": username_clean, "ip": client_ip},
                        triggered_by=f"user:{username_clean}",
                        db=db,
                    )
                except Exception as log_err:
                    print(f"⚠️ Could not write auto_provision_ad_user log: {log_err}")

        if not user:
            print(f"❌ Login attempt failed: User '{username_clean}' not found in DB")
            try:
                await record_transaction_log(
                    category="user_auth",
                    action="login_unknown",
                    status="failed",
                    message=f"เข้าสู่ระบบล้มเหลว: ไม่พบบัญชีผู้ใช้ '{username_clean}'",
                    details={"username": username_clean, "ip": client_ip},
                    triggered_by=f"user:{username_clean}",
                )
            except Exception as log_err:
                print(f"⚠️ Could not write login_unknown log: {log_err}")

            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect username or password",
            )

    if not user.is_active:
        print(f"❌ Login attempt failed: User '{username_clean}' is deactivated")
        try:
            await record_transaction_log(
                category="user_auth",
                action="login_deactivated",
                status="failed",
                message=f"เข้าสู่ระบบล้มเหลว: บัญชีผู้ใช้ '{username_clean}' ถูกระงับการใช้งาน",
                details={"username": username_clean, "department": user.department, "ip": client_ip},
                triggered_by=f"user:{username_clean}",
            )
        except Exception as log_err:
            print(f"⚠️ Could not write login_deactivated log: {log_err}")

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is deactivated",
        )

    # ──────────────────────────────────────────────────────────────────────────
    # Check Authentication Mode: Active Directory (AD) vs Local App Password
    # ──────────────────────────────────────────────────────────────────────────
    use_ad = getattr(user, "use_ad_auth", False)

    if use_ad:
        # Authenticate via Active Directory Gateway
        ad_success, ad_message, raw_resp = await verify_ad_credentials(
            db=db,
            username=username_clean,
            password=req.password,
        )

        if not ad_success:
            print(f"❌ AD Login failed for '{username_clean}': {ad_message}")
            try:
                await record_transaction_log(
                    category="user_auth",
                    action="login_ad",
                    status="failed",
                    message=f"เข้าสู่ระบบผ่าน Active Directory (AD) ล้มเหลว: {ad_message}",
                    details={
                        "username": username_clean,
                        "auth_method": "AD",
                        "department": user.department,
                        "ip": client_ip,
                        "error": ad_message,
                    },
                    triggered_by=f"user:{username_clean}",
                )
            except Exception as log_err:
                print(f"⚠️ Could not write login_ad fail log: {log_err}")

            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"การเข้าสู่ระบบด้วย Active Directory ล้มเหลว: {ad_message}",
            )

        # AD Login Success
        print(f"🔑 AD Login successful for '{username_clean}'")
        ciam_cfg_bg = await get_ciam_settings(db)
        try:
            if ciam_cfg_bg.get("ciam_break_glass_active"):
                await record_transaction_log(
                    category="security_break_glass",
                    action="fallback_ad_login",
                    status="success",
                    message=f"เข้าสู่ระบบผ่าน AD Gateway สำรองในช่วง Break-Glass: '{username_clean}'",
                    details={
                        "username": username_clean,
                        "gateway": ciam_cfg_bg.get("ciam_ad_gateway_url"),
                        "department": user.department,
                        "ip": client_ip,
                    },
                    triggered_by=f"user:{username_clean}",
                    ip_address=client_ip,
                )
            else:
                await record_transaction_log(
                    category="user_auth",
                    action="login_ad",
                    status="success",
                    message=f"เข้าสู่ระบบผ่าน Active Directory (AD) สำเร็จ",
                    details={
                        "username": username_clean,
                        "auth_method": "AD",
                        "department": user.department,
                        "ip": client_ip,
                    },
                    triggered_by=f"user:{username_clean}",
                    ip_address=client_ip,
                )
        except Exception as log_err:
            print(f"⚠️ Could not write login_ad success log: {log_err}")

    else:
        # Authenticate via Local App Password with AD Fallback
        local_matched = verify_password(req.password, user.password_hash)

        if not local_matched:
            # Fallback check against AD if enabled globally
            ad_cfg = await get_ad_settings(db)
            if ad_cfg.get("ad_enabled") and ad_cfg.get("ad_gateway_url"):
                ad_success, ad_message, _ = await verify_ad_credentials(
                    db=db,
                    username=username_clean,
                    password=req.password,
                )
                if ad_success:
                    local_matched = True
                    user.use_ad_auth = True
                    await db.commit()
                    print(f"🔑 AD Fallback Login successful for user '{username_clean}' (switched to AD auth)")
                    ciam_cfg_bg = await get_ciam_settings(db)
                    if ciam_cfg_bg.get("ciam_break_glass_active"):
                        try:
                            await record_transaction_log(
                                category="security_break_glass",
                                action="fallback_ad_login",
                                status="success",
                                message=f"เข้าสู่ระบบผ่าน AD Gateway สำรองในช่วง Break-Glass: '{username_clean}'",
                                details={
                                    "username": username_clean,
                                    "gateway": ciam_cfg_bg.get("ciam_ad_gateway_url"),
                                    "department": user.department,
                                    "ip": client_ip,
                                },
                                triggered_by=f"user:{username_clean}",
                                ip_address=client_ip,
                            )
                        except Exception:
                            pass

        if not local_matched:
            print(f"❌ Password mismatch for user '{username_clean}'")
            try:
                await record_transaction_log(
                    category="user_auth",
                    action="login_local",
                    status="failed",
                    message="เข้าสู่ระบบล้มเหลว: รหัสผ่านไม่ถูกต้อง",
                    details={
                        "username": username_clean,
                        "auth_method": "LOCAL",
                        "department": user.department,
                        "ip": client_ip,
                    },
                    triggered_by=f"user:{username_clean}",
                )
            except Exception as log_err:
                print(f"⚠️ Could not write login_local fail log: {log_err}")

            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect username or password",
            )

        # Local Login Success
        print(f"🔑 Local Login successful for user '{username_clean}'")
        try:
            await record_transaction_log(
                category="user_auth",
                action="login_local",
                status="success",
                message="เข้าสู่ระบบผ่าน Local App Password สำเร็จ",
                details={
                    "username": username_clean,
                    "auth_method": "LOCAL",
                    "department": user.department,
                    "ip": client_ip,
                },
                triggered_by=f"user:{username_clean}",
            )
        except Exception as log_err:
            print(f"⚠️ Could not write login_local success log: {log_err}")

    # ──────────────────────────────────────────────────────────────────────────
    # Check 90-Day Forced Password Expiration for Local Accounts (หมวด G v2.12.0)
    # ──────────────────────────────────────────────────────────────────────────
    must_change = False
    days_left = None
    if not getattr(user, "use_ad_auth", False):
        is_expired, days_left = is_password_expired(user.password_changed_at, user.created_at)
        must_change = bool(user.must_change_password or is_expired)
        if is_expired and not user.must_change_password:
            user.must_change_password = True

    # Safely update last_login_at
    try:
        user.last_login_at = datetime.now(timezone.utc)
        await db.commit()
    except Exception as e:
        print(f"⚠️ Notice: Skipping last_login_at update: {e}")
        await db.rollback()

    ciam_cfg = await get_ciam_settings(db)
    ttl_minutes = int(ciam_cfg.get("ciam_session_ttl_minutes", 480))
    await touch_session_activity(user.username, clear_revocation=True)

    access_token = create_access_token(
        subject=user.username,
        expires_delta=timedelta(minutes=ttl_minutes),
    )
    refresh_token = create_refresh_token(subject=user.username)

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        must_change_password=must_change,
        days_until_password_expiry=days_left,
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(
    request: RefreshTokenRequest,
    http_request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Generate new access token using valid refresh token."""
    enforce_rate_limit(auth_aux_rate_limiter, extract_client_ip(http_request))
    payload = decode_token(request.refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )

    username = payload.get("sub")
    stmt = select(User).where(User.username == username, User.is_active == True)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or deactivated",
        )

    ciam_cfg = await get_ciam_settings(db)
    idle_minutes = int(ciam_cfg.get("ciam_idle_timeout_minutes", 30))
    ttl_minutes = int(ciam_cfg.get("ciam_session_ttl_minutes", 480))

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
                headers={"X-Session-Expired": "idle_timeout"},
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been revoked",
        )

    new_access_token = create_access_token(
        subject=user.username,
        expires_delta=timedelta(minutes=ttl_minutes),
    )
    new_refresh_token = create_refresh_token(subject=user.username)

    return TokenResponse(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        token_type="bearer",
    )


@router.post("/heartbeat")
async def session_heartbeat(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Extend active user session and reset server-side idle inactivity timer."""
    ciam_cfg = await get_ciam_settings(db)
    return {
        "status": "ok",
        "username": current_user.username,
        "idle_timeout_minutes": int(ciam_cfg.get("ciam_idle_timeout_minutes", 30)),
        "idle_warning_seconds": int(ciam_cfg.get("ciam_idle_warning_seconds", 60)),
    }


@router.post("/logout")
async def logout_session(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    reason: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
):
    """Invalidate active server-side session and record logout or idle_timeout audit trail."""
    client_ip = extract_client_ip(request)
    username: Optional[str] = None

    if authorization and authorization.lower().startswith("bearer "):
        raw_token = authorization.split(" ", 1)[1].strip()
        decoded = decode_token(raw_token)
        if decoded and decoded.get("sub"):
            username = str(decoded.get("sub"))
        else:
            try:
                unverified = jwt.get_unverified_claims(raw_token)
                if unverified and unverified.get("sub"):
                    username = str(unverified.get("sub"))
            except Exception:
                username = None

    if username:
        await revoke_user_sessions(username)
        if reason == "idle_timeout":
            ciam_cfg = await get_ciam_settings(db)
            idle_minutes = int(ciam_cfg.get("ciam_idle_timeout_minutes", 30))
            await record_transaction_log(
                category="ciam_sso",
                action="session_idle_timeout",
                status="info",
                message=f"ระบบตัดเซสชันและออกจากระบบอัตโนมัติเนื่องจากไม่มีการใช้งานเกิน {idle_minutes} นาที (Idle Timeout)",
                details={"idle_minutes": idle_minutes, "user": username, "ip": client_ip},
                triggered_by="system:idle_timeout",
                ip_address=client_ip,
            )
        else:
            await record_transaction_log(
                category="user_auth",
                action="logout",
                status="info",
                message=f"ผู้ใช้งาน '{username}' ออกจากระบบ",
                details={"username": username, "ip": client_ip, "reason": reason or "manual"},
                triggered_by=f"user:{username}",
                ip_address=client_ip,
            )

    return {"status": "success", "message": "Session terminated"}


@router.get("/me", response_model=UserMeResponse)
async def get_me(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Get current user details along with permission list for sidebar & route protection."""
    all_menus_stmt = (
        select(Menu)
        .where(Menu.is_active == True, Menu.path.is_not(None))
        .order_by(Menu.parent_id.asc().nullsfirst(), Menu.sort_order.asc(), Menu.id.asc())
    )
    all_menus = (await db.execute(all_menus_stmt)).scalars().all()

    is_admin_group = _is_admin_user(current_user)

    matrix_map = {}
    if current_user.group_id:
        stmt = select(AuthMatrix).where(AuthMatrix.group_id == current_user.group_id)
        matrix_rows = (await db.execute(stmt)).scalars().all()
        matrix_map = {row.menu_id: row for row in matrix_rows}

    permissions: list[PermissionItem] = []
    for menu in all_menus:
        entry = matrix_map.get(menu.id)
        is_restricted_settings = menu.path == "/admin/settings" and not is_admin_group
        permissions.append(
            PermissionItem(
                menu_id=menu.id,
                menu_name=menu.name,
                menu_path=menu.path,
                can_view=False if is_restricted_settings else (True if is_admin_group else (entry.can_view if entry else False)),
                can_create=False if is_restricted_settings else (True if is_admin_group else (entry.can_create if entry else False)),
                can_edit=False if is_restricted_settings else (True if is_admin_group else (entry.can_edit if entry else False)),
                can_delete=False if is_restricted_settings else (True if is_admin_group else (entry.can_delete if entry else False)),
            )
        )

    # Determine effective allowed_item_groups (Group restriction with User specific override)
    effective_groups = get_effective_user_allowed_groups(current_user)

    # Determine default landing page from Group
    default_landing = (
        current_user.group.default_page
        if current_user.group and current_user.group.default_page
        else "/dashboard"
    )

    # ──────────────────────────────────────────────────────────────────────────
    # Check 90-Day Forced Password Expiration for Local Accounts (หมวด G v2.12.0)
    # ──────────────────────────────────────────────────────────────────────────
    is_ad = getattr(current_user, "use_ad_auth", False)
    must_change = False
    days_left = None
    if not is_ad:
        is_expired, days_left = is_password_expired(current_user.password_changed_at, current_user.created_at)
        must_change = bool(current_user.must_change_password or is_expired)

    return UserMeResponse(
        id=current_user.id,
        username=current_user.username,
        full_name=current_user.full_name,
        email=current_user.email,
        telegram_chat_id=current_user.telegram_chat_id,
        telegram_inbound_notify=current_user.telegram_inbound_notify,
        department=current_user.department,
        use_ad_auth=is_ad,
        group_id=current_user.group_id,
        group_name=current_user.group.name if current_user.group else None,
        allowed_item_groups=effective_groups,
        default_page=default_landing,
        permissions=permissions,
        must_change_password=must_change,
        days_until_password_expiry=days_left,
        password_changed_at=current_user.password_changed_at,
    )


@router.post("/local/change-password")
async def change_local_password(
    req: ChangeLocalPasswordRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    request: Request,
):
    """
    Enterprise Local Password Policy (หมวด G v2.12.0):
    Allows local users (including emergency Break-Glass admin) to change their password,
    enforcing strict password complexity and the 90-day rotation framework.
    """
    client_ip = extract_client_ip(request)

    # 1. Verify old password
    if not verify_password(req.old_password, current_user.password_hash):
        await record_transaction_log(
            category="user_auth",
            action="change_password_failed",
            status="failed",
            message=f"เปลี่ยนรหัสผ่านล้มเหลว: รหัสผ่านเดิมไม่ถูกต้อง ({current_user.username})",
            details={"username": current_user.username, "ip": client_ip, "reason": "Old password mismatch"},
            triggered_by=f"user:{current_user.username}",
            db=db,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="รหัสผ่านเดิมไม่ถูกต้อง",
        )

    # 2. Check confirm password if provided
    if req.confirm_password and req.confirm_password != req.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน",
        )

    # 3. Prevent using identical password
    if req.old_password == req.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม",
        )

    # 4. Strict Complexity Validation (8-16 chars, upper, lower, digit, special, no username)
    complexity_err = validate_password_complexity(req.new_password, username=current_user.username)
    if complexity_err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=complexity_err,
        )

    # 5. Update password hash, update password_changed_at, clear must_change_password
    current_user.password_hash = hash_password(req.new_password)
    current_user.password_changed_at = datetime.now(timezone.utc)
    current_user.must_change_password = False
    await db.commit()

    # 6. Record ISO 27001 Security Audit Log
    await record_transaction_log(
        category="user_auth",
        action="change_password_success",
        status="success",
        message=f"เปลี่ยนรหัสผ่านบัญชีท้องถิ่นสำเร็จ (รอบอายุ 90 วัน): '{current_user.username}'",
        details={
            "username": current_user.username,
            "ip": client_ip,
            "complexity_verified": True,
            "policy": "90_DAY_ROTATION",
        },
        triggered_by=f"user:{current_user.username}",
        db=db,
    )

    return {
        "status": "SUCCESS",
        "message": "เปลี่ยนรหัสผ่านใหม่เรียบร้อยแล้ว (มีอายุการใช้งาน 90 วัน)",
        "password_changed_at": current_user.password_changed_at,
    }
