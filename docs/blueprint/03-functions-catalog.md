# 03 — Functions & Modules Catalog (IRM)

## 1. Backend API Routers (`backend/app/routers/`)

| Router File | Prefix / Endpoints | Responsibility & Key Rules |
| :--- | :--- | :--- |
| `auth.py` | `/api/auth/*`, `/api/v1/auth/login-challenge` | Login (3-layer bot defense + HMAC challenge + AD/Local/Break-Glass), JWT refresh, `/heartbeat`, `/logout`, `/me`, `/local/change-password` |
| `sso.py` | `/api/auth/sso/*` (`/config`, `/authorize-url`, `/callback`, `/break-glass-toggle`) | OIDC PKCE S256 (supports `prompt=login`, `reason`), rate-limited callback, RS256 JWKS (`iss`/`aud`/`exp`), auto-provision Least Privilege, Admin Break-Glass + Telegram alert |
| `central_management.py` | `/api/v1/directory/accounts`, `/api/directory/accounts`, `.../status` | M2M SCIM-like endpoints (`X-Management-API-Key` + `X-CIAM-Origin-IP`), returns `framework_version: 2.20.0`, Local password seeding, Instant session revocation |
| `system_blueprint.py` | `/api/v1/system/blueprint`, `/export` (and `/api/system/blueprint*`) | Admin/Auditor-only Docs-as-Code reader & Markdown exporter with `VIEW_SYSTEM_BLUEPRINT` / `EXPORT_SYSTEM_BLUEPRINT` audit logs (`5105`) |
| `settings.py` | `/api/settings/*` | Strict Admin-only (`require_strict_admin`) dynamic `system_settings` CRUD (masks secret keys on GET, logs `4719` on changes/key rotation), CIAM SSO settings & test, SAP/SMTP/Telegram tests |
| `ai_copilot.py` | `/api/ai/status`, `/api/settings/ai*`, `/api/ai/chat` | Non-sensitive `/api/ai/status` (`{"enabled": bool}`) for widget, Strict Admin-only `/api/settings/ai*`, RBAC-scoped Strict Read-Only AI assistant, DLP scrubber, zero-training headers |
| `operation.py` | `/api/operation/*` | Purchasing workspace: Open POs, inline estimate updates, SubItem split/delete, accept supplier, confirm, lock/unlock, portal link |
| `calendar.py` | `/api/calendar` | Monthly/Yearly delivery calendar & cross-year universal search |
| `receiving_checklist.py` | `/api/receiving-checklist/*` | Daily physical receiving checklist for warehouse/QC/security |
| `items.py` | `/api/items/*` | Append-only Item Master management (`lead_time_days`, `notify_alert_days`, `is_new`) |
| `suppliers.py` | `/api/suppliers/*` | Append-only Supplier Master, bulk update, portal email broadcast |
| `supplier_portal.py` | `/api/supplier-portal/token/{token}` | Public cryptographic supplier confirmation portal (one-time submit lock) |
| `history.py` | `/api/history/*` | Closed PO items (`LineStatus = 'C'`) & item audit trail |
| `dashboard.py` | `/api/dashboard/analytics` | KPI summaries, overdue/near-due counts, group breakdown |
| `sap.py` | `/api/sap/*` | On-prem SAP agent inbound push, agent script generator, manual sync |
| `qms_integration.py` | `/api/external/qms/inbound-deliveries` | Read-only pull API for QMS (`X-API-Key` / Bearer) + Transaction Log + Telegram notify |
| `users.py` / `groups.py` / `menus.py` / `auth_matrix.py` | `/api/users/*`, `/api/groups/*`, `/api/menus/*`, `/api/auth-matrix` | RBAC user, group, menu, and permission matrix administration + Telegram deep-link binding |
| `logs.py` / `telegram.py` | `/api/logs/*` (`/export` before `/{log_id}`), `/api/telegram/*` | Audit trail viewer (Event ID/Severity filters + CSV/ECS/CEF export `5602`), Telegram webhook & Strict Admin-only webhook controls |

## 2. Core Services & Utilities (`backend/app/services/` & `backend/app/utils/`)

| Module | Key Functions / Classes | Purpose |
| :--- | :--- | :--- |
| `ciam_config_service.py` | `CIAM_FRAMEWORK_VERSION` (`2.20.0`), `get_ciam_settings`, `invalidate_ciam_cache`, `test_ciam_connection_sync` | Dynamic CIAM config cache from `system_settings` (Zero `.env`) + SSRF-guarded discovery/JWKS check |
| `event_taxonomy.py` | `resolve_event_metadata`, `redact_sensitive_data`, `should_ship_to_ciam` | Windows-aligned numeric Event IDs (`4624`–`5603`), severity mapping, and recursive secret redaction |
| `ciam_log_shipper.py` | `ship_transaction_log_to_ciam`, `schedule_ciam_log_ship`, `test_ciam_log_ingest`, `invalidate_shipper_cache` | Non-blocking best-effort shipping (`ciam_log_shipping_enabled`) & diagnostic test (`5504`) to `POST /api/v1/logs/ingest` (`follow_redirects=False`, SSRF-guarded) |
| `ciam_sso_client.py` | `CiamSsoClient` (`generate_pkce`, `get_authorize_url`, `exchange_code_for_tokens`, `verify_id_token`) | OIDC PKCE client + JWKS RS256 verification (`iss`, `aud`, `exp`) with `NoRedirectHandler` |
| `session_activity_service.py` | `touch_session_activity`, `revoke_user_sessions`, `check_and_slide_session` | Redis + memory fallback sliding idle timeout & instant revocation |
| `log_service.py` | `record_transaction_log`, `_resolve_log_ip` | Mandatory `ip_address`, `event_id`, `severity` audit logging + non-blocking CIAM shipping |
| `bot_defense.py` | `SlidingWindowRateLimiter`, `spoke_rate_limiter`, `auth_aux_rate_limiter`, `ai_chat_rate_limiter`, `notification_rate_limiter`, `portal_rate_limiter`, `enforce_rate_limit`, `create_login_challenge`, `verify_login_challenge`, `extract_client_ip` | Scoped rate limiting, honeypot support, and HMAC timing challenge |
| `url_guard.py` | `validate_outbound_url`, `NoRedirectHandler`, `build_no_redirect_opener` | OWASP API7/API10 SSRF guard (blocks metadata/link-local) and redirect-disabled HTTP opener |
| `dependencies.py` | `get_current_user`, `require_strict_admin`, `require_permission`, `require_any_permission`, `get_effective_user_allowed_groups`, `is_user_allowed_group` | JWT + idle session check, strict Admin-only settings guard (`403`), RBAC matrix enforcement, Auditor read-only guard, item-group scoping |
| `password_policy.py` | `validate_password_complexity`, `is_password_expired` | 8–16 char complexity + 90-day local password rotation check |
| `request_context.py` | `current_request_ip`, `extract_first_ip` | Request-scoped `ContextVar` capturing first-hop client IP |
| `sap_service.py` | `sync_sap_open_pos` | One-way SAP B1 Report 8 ingestion + FIFO allocation + master append |
| `email_service.py` | `send_batch_portal_emails`, `send_pu_daily_reminder_email` | Supplier token emailer (Mon/Thu reuse) & PU 2-sheet Excel reminder |
| `telegram_service.py` | `send_telegram_message_detailed`, `send_telegram_morning_summary`, `send_user_inbound_daily_dm` | Group alerts & RBAC-filtered personal daily inbound DM |
| `ai_copilot_service.py` | `sanitize_context_for_privacy`, `detect_mutation_intent`, `build_rbac_context_for_query` | DLP scrubber, zero-training headers, read-only analytical tools |
| `scheduler.py` | `start_scheduler`, `stop_scheduler`, `_normalize_hm` | APScheduler cron & minute-checker orchestration |
