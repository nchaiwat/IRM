# 02 — Business Flows & Security Sequences (IRM)

## 1. End-to-End Raw Material & Portal Flow

```mermaid
sequenceDiagram
    autonumber
    participant SAP as SAP B1 (Report 8)
    participant Cron as APScheduler / Manual Sync
    participant IRM as IRM Backend & DB
    participant Sup as Supplier Portal
    participant PU as Purchasing (Operation)
    participant QMS as QMS System

    Cron->>SAP: 06:45 AM Read-Only Open PO Query (LineStatus = 'O')
    SAP-->>IRM: Sync POHeaders, POItems, ItemMasters (append-only), SupplierMasters
    Cron->>Sup: Mon & Thu 08:00 AM Email + Cryptographic Portal Token (Reuse in active window)
    Sup->>IRM: GET /api/supplier-portal/token/{token}
    Sup->>IRM: POST /api/supplier-portal/token/{token}/submit (Lock item to supplier_responded)
    PU->>IRM: POST /api/operation/{item_id}/accept-supplier & /confirm (or split SubItems)
    QMS->>IRM: GET /api/external/qms/inbound-deliveries (X-API-Key Pull Model)
    IRM-->>QMS: Confirmed delivery schedule + Audit Log + Telegram Alert
```

## 2. Central IAM OIDC SSO, RFC 9700 & Coordinated Idle Timeout (v2.17.0)

```mermaid
sequenceDiagram
    autonumber
    participant Browser as User Browser
    participant FE as IRM Frontend
    participant BE as IRM Backend
    participant Redis as Redis Activity Store
    participant CIAM as Central IAM (OIDC IdP)

    alt Portal Launch (RFC 9700)
        CIAM->>FE: Navigate /auth/start?launch=portal
        FE->>FE: บันทึก pending_launch_origin=portal
        FE->>BE: POST /api/auth/sso/authorize-url (PKCE S256 + state)
    else Login Page SSO Button
        Browser->>FE: Click Window Asia SSO
        FE->>FE: บันทึก pending_launch_origin=direct
        Note over FE: If ?reason=idle_timeout -> attach prompt=login & reason=idle_timeout
        FE->>BE: POST /api/auth/sso/authorize-url
    end

    BE-->>FE: authorize_url + code_verifier + state
    FE->>CIAM: Redirect /api/v1/oauth/authorize
    CIAM-->>FE: Redirect /auth/callback?code=...&state=...
    FE->>BE: POST /api/auth/sso/callback (rate-limited)
    BE->>CIAM: POST /api/v1/oauth/token & GET /.well-known/jwks.json
    BE->>BE: Verify RS256, iss, aud, exp + Check User.is_active + Auto-provision Least Privilege
    BE->>Redis: touch_session_activity(username, clear_revocation=True)
    BE-->>FE: Spoke JWT access_token & refresh_token
    FE->>FE: บันทึก irm_auth_provider='sso' + irm_launch_origin=('portal'|'direct')

    Note over FE,BE: Manual Logout (Entry-Origin-Aware v2.19.0)
    alt Local Login (irm_auth_provider='local')
        FE->>FE: ล้าง Token แล้ว Redirect ตรงไป /login (ห้ามไป CIAM)
    else Direct SSO (irm_launch_origin='direct')
        FE->>CIAM: GET /api/v1/oauth/logout?full_logout=1&post_logout_redirect_uri=.../login
    else Portal Launch (irm_launch_origin='portal')
        FE->>CIAM: GET /api/v1/oauth/logout?return_to_portal=1&post_logout_redirect_uri=.../login
    end

    Note over FE,BE: Idle Timeout Enforcement (Dual-Timer: TTL + Inactivity)
    FE->>BE: POST /api/auth/logout?reason=idle_timeout
    BE->>Redis: revoke_user_sessions(username) + Log TO-01
    alt irm_auth_provider='sso'
        FE->>CIAM: GET /api/v1/oauth/logout?full_logout=1&reason=idle_timeout&post_logout_redirect_uri=...
        CIAM-->>FE: Redirect /login?reason=idle_timeout
    else irm_auth_provider='local'
        FE->>FE: Redirect ตรงไป /login?reason=idle_timeout
    end
```

## 3. Direct Login with 3-Layer In-App Bot Defense (v2.16.0)

1. Frontend `/login` calls `GET /api/v1/auth/login-challenge` (receiving HMAC-signed `ts_ms.nonce.sig`) and captures `performance.now()`.
2. Layer 1 (`spoke_rate_limiter`): max 10 requests / 60s per client IP (excluding corporate whitelist); returns `HTTP 429` + `Retry-After`.
3. Layer 2 (Honeypot): hidden `corporate_fax` / `security_honey` inputs trigger silent `HTTP 401` + `bot_honeypot_detected` log.
4. Layer 3 (Clock-Skew-Proof Timing Guard): `verify_login_challenge` checks server-clock `delta_ms >= 350` and `<= 24h` (emitting `X-Challenge-Expired: 1` when expired), with `client_elapsed_ms >= 350` fallback.
5. Local accounts enforce 90-day rotation (`password_changed_at`, `must_change_password`) via `ForcedPasswordChangeModal`; AD logins during Break-Glass log `BG-02` (`security_break_glass` / `fallback_ad_login`).

## 5. OWASP API Security Top 10 (2023) Controls (`v2.18.0`)

1. **Object & Function Access Control (API1 / API5):**
   - `operation.py` & `history.py` enforce `require_permission` plus item-group ownership (`_assert_item_group_access`) on every single-record mutation and audit endpoint.
   - `supplier_portal.py` accepts cryptographic `SupplierPortalToken` only (no raw `supplier_code` fallback) and validates `POHeader.supplier_code` / `po_number` ownership on every submitted `item_id`.
   - `dependencies.py` enforces strict Read-Only restriction for the `Auditor` group on `create` / `edit` / `delete` actions.
2. **Scoped Rate Limiting & Payload Caps (API4 / API6):**
   - Separate sliding-window limiters govern Login/SSO Callback (`spoke_rate_limiter`), Refresh/Authorize (`auth_aux_rate_limiter`), AI Copilot (`ai_chat_rate_limiter`), Email/Telegram triggers (`notification_rate_limiter`), and Supplier Portal (`portal_rate_limiter`).
   - `main.py` enforces `HTTP 413` above `2 MB` (`10 MB` for `/api/sap/inbound-push`, `/api/items/bulk-update`, `/api/suppliers/bulk-update`).
3. **SSRF & Outbound HTTP Hardening (API7 / API10):**
   - `url_guard.py` (`validate_outbound_url`) blocks cloud metadata (`169.254.0.0/16`, `metadata.google.internal`, `fd00:ec2::254`), embedded credentials, and unauthorized hosts while permitting configured intranet AD Gateway / Ollama / SAP API hosts.
   - All `httpx` and `urllib` outbound calls set `follow_redirects=False` / `NoRedirectHandler`.

## 6. Strict Admin-Only Settings, Windows Event IDs & Log Ingestion (`v2.20.0`)

1. **Strict Admin-Only Settings RBAC (Section 17.1):**
   - `require_strict_admin` restricts all `/api/settings/*`, `/api/telegram/*` webhook controls, `/api/sap/*` agent/token controls, and `/api/auth/sso/break-glass-toggle` strictly to `SUPER_ADMIN` / `ADMIN` (`HTTP 403 Forbidden` for `AUDITOR`, `IT_HELPDESK`, `PU User`, `Viewer`).
   - `/admin/settings` is hard-hidden in `/api/menus`, forced `false` in `/api/auth/me` and `/api/auth-matrix` for non-Admin groups, and guarded on Frontend before issuing any settings API call.
   - `SpokeCopilotWidget` reads `GET /api/ai/status` (returns only `{"enabled": bool}`) so regular users retain AI chat without accessing `/api/settings/ai`.
   - `Auditor` retains read-only access to `/admin/settings/blueprint` and `/api/v1/system/blueprint*` per Section 15.2.
2. **Windows-Aligned Event ID Taxonomy & Non-Blocking Shipping (Section 17.2–17.4):**
   - Every `transaction_logs` entry receives a numeric `event_id` (`4624`–`4740`, `5105`, `5301`, `5601`–`5603`) and `severity` (`INFO`/`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`) via `event_taxonomy.py`.
   - `ciam_log_shipper.py` ships security, identity, policy, governance, and export events asynchronously (`asyncio.create_task`, `timeout=2.5s`, `follow_redirects=False`, SSRF-guarded) to `POST {ciam_base_url}/api/v1/logs/ingest` using `external_event_id: "irm-tx-{id}"` and recursive secret redaction (`***REDACTED***`).
3. **Expandable Audit Log Explorer & SIEM Export (Section 17.5):**
   - `GET /api/logs` supports `event_id` & `severity` filtering; `GET /api/logs/export?format=csv|json|cef` exports UTF-8 CSV, Elastic Common Schema (`ECS 8.11`), and `CEF:0` formats.

## 4. Scheduled Automation Jobs (`Asia/Bangkok`)

| Schedule | Job Function | Safeguard / Behavior |
| :--- | :--- | :--- |
| Daily `00:30` | `job_daily_purge_old_logs` | Purges `transaction_logs` older than `log_retention_days` (default 15) |
| Daily `06:45` | `job_sync_sap_daily` | One-way SAP B1 Open PO sync (`Report 8`) |
| Mon & Thu `08:00` | `job_send_portal_emails_round1/2` | Guarded by `mail_schedule_enabled`; reuses active window token |
| Minute-Checker | `job_daily_morning_telegram_summary` | Normalized `HH:MM` check + daily debounce |
| Minute-Checker | `job_daily_pu_remind_email` | Sends 2-sheet Excel to active `PU User` emails |
| Minute-Checker | `job_daily_inbound_telegram_dm` | Per-user Telegram DM filtered by `allowed_item_groups` |
