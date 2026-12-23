"""
Windows-Aligned Numeric Event ID Taxonomy, Severity Resolution, and Secret Redaction.
Compliant with Window Asia Enterprise Central IAM Integration Specification v2.20.0 (Section K / Item 17.2).
"""

from typing import Any

VALID_SEVERITIES = {"INFO", "LOW", "MEDIUM", "HIGH", "CRITICAL"}

SENSITIVE_KEY_FRAGMENTS = (
    "password",
    "passwd",
    "token",
    "secret",
    "api_key",
    "apikey",
    "authorization",
    "cookie",
    "private_key",
    "client_secret",
    "credential",
)

POLICY_SETTING_ACTIONS = {
    "update_ciam_settings",
    "update_ai_settings",
    "update_system_settings",
    "regenerate_management_api_key",
    "regenerate_qms_api_key",
    "regenerate_sap_ingest_token",
    "purge_old_logs",
    "register_telegram_webhook",
    "delete_telegram_webhook",
}

LOGIN_FAILED_ACTIONS = {
    "login_failed",
    "login_rejected",
    "login_unknown",
    "login_deactivated",
    "account_deactivated",
    "unauthorized_access",
    "ip_forbidden",
    "qms_auth_failed",
}

BOT_OR_LOCKOUT_ACTIONS = {
    "ip_rate_limited",
    "bot_honeypot_detected",
    "bot_timing_violation",
    "protected_account_blocked",
}

SECURITY_SHIP_CATEGORIES = {
    "user_auth",
    "ciam_sso",
    "security_break_glass",
    "central_management",
    "system_setting",
    "user_management",
    "qms_integration",
    "qms_export",
    "system_audit",
}

NOISY_ROUTINE_CATEGORIES = {
    "sap_sync",
    "telegram_alert",
    "telegram_test",
    "telegram_inbound_dm",
    "supplier_email",
    "pu_remind_email",
    "supplier_portal",
}


def resolve_event_metadata(
    category: str,
    action: str,
    status: str,
    explicit_event_id: int | None = None,
    explicit_severity: str | None = None,
    details: Any = None,
) -> tuple[int, str, str]:
    """
    Map IRM (category, action, status) to Windows-aligned numeric (event_id, action_type, severity).
    Follows Microsoft Windows Security Event IDs (46xx/47xx) and CIAM extension codes (51xx-56xx).
    """
    cat = (category or "").strip().lower()
    act = (action or "").strip().lower()
    st = (status or "").strip().lower()

    event_id = 5603
    action_type = f"SPOKE_{(action or 'EVENT').strip().upper()[:60]}"
    severity = "INFO"

    if act in ("view_system_blueprint", "export_system_blueprint"):
        event_id, action_type, severity = 5105, "SPOKE_BLUEPRINT_ACCESS", "INFO"
    elif act in ("toggle_break_glass", "fallback_ad_login") or cat == "security_break_glass":
        event_id, action_type, severity = 5601, "SPOKE_BREAK_GLASS", "CRITICAL"
    elif act in BOT_OR_LOCKOUT_ACTIONS:
        event_id, action_type, severity = 4740, "SPOKE_RATE_LIMIT_OR_BOT_BLOCK", "HIGH"
    elif act == "session_idle_timeout":
        event_id, action_type, severity = 4647, "SPOKE_IDLE_TIMEOUT", "LOW"
    elif act == "logout":
        event_id, action_type, severity = 4634, "SPOKE_LOGOUT", "INFO"
    elif cat == "ciam_sso" and act == "login_success" and st == "success":
        event_id, action_type, severity = 4648, "SPOKE_SSO_LOGIN_SUCCESS", "INFO"
    elif act == "change_password_success":
        event_id, action_type, severity = 4723, "SPOKE_PASSWORD_CHANGED", "LOW"
    elif act == "change_password_failed":
        event_id, action_type, severity = 4625, "SPOKE_PASSWORD_CHANGE_FAILED", "MEDIUM"
    elif act == "reset_password":
        event_id, action_type, severity = 4724, "SPOKE_PASSWORD_RESET", "MEDIUM"
    elif act in ("create_user", "create_account", "auto_provision_user", "auto_provision_ad_user"):
        event_id, action_type, severity = 4720, "SPOKE_USER_CREATED", "LOW"
    elif act == "delete_user":
        event_id, action_type, severity = 4726, "SPOKE_USER_DELETED", "HIGH"
    elif act == "enable_user":
        event_id, action_type, severity = 4722, "SPOKE_USER_ENABLED", "LOW"
    elif act == "disable_user":
        event_id, action_type, severity = 4725, "SPOKE_USER_DISABLED", "HIGH"
    elif act == "update_account_status":
        is_active = None
        if isinstance(details, dict):
            if "is_active" in details:
                is_active = bool(details.get("is_active"))
            elif "new_status" in details:
                is_active = str(details.get("new_status")).strip().lower() in ("active", "true", "enabled")
        if is_active is True:
            event_id, action_type, severity = 4722, "SPOKE_USER_ENABLED", "LOW"
        else:
            event_id, action_type, severity = 4725, "SPOKE_USER_DISABLED", "HIGH"
    elif act in ("update_auth_matrix", "update_group", "create_group", "delete_group", "update_user_role"):
        event_id, action_type, severity = 4728, "SPOKE_PRIVILEGE_CHANGED", "HIGH"
    elif act in ("update_username", "update_user") or (cat == "telegram_inbound_dm" and act == "telegram_dm"):
        event_id, action_type, severity = 4738, "SPOKE_PROFILE_UPDATED", "LOW"
    elif act in LOGIN_FAILED_ACTIONS:
        event_id, action_type, severity = 4625, "SPOKE_LOGIN_FAILED", "MEDIUM"
    elif act in ("login_local", "login_ad"):
        if st == "success":
            event_id, action_type, severity = 4624, "SPOKE_LOGIN_SUCCESS", "INFO"
        else:
            event_id, action_type, severity = 4625, "SPOKE_LOGIN_FAILED", "MEDIUM"
    elif act in POLICY_SETTING_ACTIONS or cat == "system_setting":
        event_id, action_type, severity = 4719, "SPOKE_POLICY_SETTING_CHANGED", "MEDIUM"
    elif act in ("qms_pull_deliveries", "push_qms_json", "export_logs") or cat in ("qms_export", "qms_integration"):
        event_id, action_type, severity = 5602, "SPOKE_DATA_EXPORT", "LOW"
    elif cat == "central_management" and act == "list_accounts":
        event_id, action_type, severity = 5301, "SPOKE_DIRECTORY_SYNC", "INFO"
    else:
        if st in ("failed", "error"):
            severity = "MEDIUM"
        elif st == "warning":
            severity = "LOW"
        else:
            severity = "INFO"

    if explicit_event_id is not None:
        event_id = int(explicit_event_id)
    if explicit_severity is not None:
        cand = explicit_severity.strip().upper()
        if cand in VALID_SEVERITIES:
            severity = cand

    return event_id, action_type, severity


def redact_sensitive_data(obj: Any) -> Any:
    """Recursively mask credential/secret keys inside dict or list payloads before log shipping or export."""
    if isinstance(obj, dict):
        sanitized: dict[str, Any] = {}
        for k, v in obj.items():
            key_lower = str(k).lower()
            if any(frag in key_lower for frag in SENSITIVE_KEY_FRAGMENTS):
                sanitized[k] = "***REDACTED***"
            else:
                sanitized[k] = redact_sensitive_data(v)
        return sanitized
    if isinstance(obj, list):
        return [redact_sensitive_data(item) for item in obj]
    return obj


def should_ship_to_ciam(category: str, action: str, event_id: int, status: str) -> bool:
    """
    Determine whether a transaction log event should be shipped to Central IAM (/api/v1/logs/ingest).
    Ships all security, identity, policy, governance, export, and critical events while avoiding
    routine high-volume operational noise so CIAM's 120 req/min rate limit is preserved.
    """
    cat = (category or "").strip().lower()
    st = (status or "").strip().lower()

    if event_id != 5603:
        return True
    if cat in SECURITY_SHIP_CATEGORIES:
        return True
    if st in ("failed", "error") and cat not in NOISY_ROUTINE_CATEGORIES:
        return True
    return False
