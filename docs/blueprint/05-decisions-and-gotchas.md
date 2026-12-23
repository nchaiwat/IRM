# 05 — Architecture Decisions & Gotchas (IRM)

## 1. Key Architecture Decision Records (ADRs)

1. **Mode A (Cloud Two-Way) Integration:** IRM runs behind Traefik/Nginx on a public domain (`irm.windowasia.com`), implementing Group A (Settings), Group B (OIDC PKCE + RFC 9700 `/auth/start` + Coordinated Idle Logout `v2.17.0` + Entry-Origin-Aware Logout `v2.19.0`), Group C (Inbound SCIM-like Directory), Group F (3-Layer Bot Defense + HMAC Challenge `v2.16.0`), Group G (90-day local password rotation), Group H (Configurable per-app idle timeout), Group I (In-app System Blueprint), and Group J (OWASP API Security Top 10 - 2023 `v2.18.0`).
2. **Zero `.env` Dependency for CIAM & AI:** Runtime SSO, idle timeout, and AI settings live in PostgreSQL `system_settings` with in-memory invalidation so rotation/Break-Glass switches require zero container rebuilds.
3. **Pure Date Standard (`DATE` + `dd/mm/yyyy`):** Delivery dates (`estimate_date`, `due_date`, `po_date`) are stored as pure `DATE` in PostgreSQL (`datetime.date` in Python) and formatted directly from `YYYY-MM-DD` strings to `dd/mm/yyyy` without `new Date()` UTC day-shifts.
4. **One-Way SAP B1 & Append-Only Masters:** SAP B1 (`Report 8`) is read-only (`06:45 AM` + manual sync); `ItemMaster` and `SupplierMaster` never auto-delete rows and preserve user-configured `lead_time_days`, `notify_alert_days`, and `allow_over_delivery`.
5. **DDL Lock Timeout Isolation:** Startup schema migrations in `init_db.py` execute each `ALTER TABLE` inside its own transaction with `SET lock_timeout = '2s';` and `asyncio.wait_for(seed_data(), timeout=15.0)` to prevent startup hangs.
6. **OWASP API Security Top 10 (`v2.18.0`):** Enforces item-group BOLA checks, strict `SupplierPortalToken` ownership (no raw `supplier_code` fallback), `require_permission` / `require_any_permission` BFLA + `Auditor` read-only guard, `secrets.compare_digest` on M2M/QMS/SAP keys, scoped rate limiters, payload limits (`2 MB` default / `10 MB` SAP & bulk Excel imports), `url_guard.validate_outbound_url` (blocks cloud metadata/link-local while allowing configured intranet AD Gateway / Ollama / SAP API hosts), `follow_redirects=False`, and disabled Swagger/OpenAPI on Production (`APP_ENV=production`).
7. **Strict Admin-Only Settings, Windows Event IDs & Non-Blocking Log Shipping (`v2.20.0`):** Enforces `require_strict_admin` across all `/api/settings/*` and webhook/agent/break-glass controls while keeping `GET /api/ai/status` minimal (`{"enabled": bool}`) for the AI Copilot widget; tags `transaction_logs` with Windows-aligned numeric `event_id` (`4624`–`5603`) and `severity`; ships security/governance events fire-and-forget to Central IAM `POST /api/v1/logs/ingest` reusing existing `ciam_base_url` and `management_api_key` (Zero `.env`, Zero redundant settings); and upgrades `/admin/logs` with inline expandable rows and `CSV` / `ECS 8.11 JSON` / `CEF` export.

## 2. Operational Gotchas

- **Auditor System Blueprint Exemption (`v2.20.0`):** Locking `/admin/settings` strictly to `SUPER_ADMIN` / `ADMIN` must explicitly preserve `Auditor` read-only access to `/admin/settings/blueprint` and `/api/v1/system/blueprint*` (Section 15.2).
- **Non-Blocking Log Shipping (`v2.20.0`):** `ciam_log_shipper.py` must run via `asyncio.create_task` with `timeout=2.5s`, `follow_redirects=False`, and recursive secret redaction so CIAM slowness or outages never break IRM login or business flows.

- **FastAPI Route Precedence:** Literal routes (`/bulk-update`, `/login-challenge`, `/blueprint/export`, `/inbound-deliveries`) must be declared before parameterized routes (`/{item_id}`, `/{user_id}`) to prevent HTTP 422 errors.
- **FastAPI `Query()` Parameters:** Never pass `enum=` to `fastapi.Query(...)` (breaks Pydantic v2 boot); use string defaults with `description=`.
- **Proxy IP Extraction:** Always read `x-ciam-origin-ip` -> `x-origin-ip` -> `x-forwarded-for` (taking `.split(",")[0].strip()`) for M2M requests, and `cf-connecting-ip` -> `x-forwarded-for` -> `x-real-ip` for user requests. Background jobs fall back to `127.0.0.1 (SYSTEM)`.
- **Break-Glass Login Banner:** `/api/auth/sso/config` returns `sso_enabled: false` when `ciam_break_glass_active` is `true`, so frontend Break-Glass notices must check `ssoConfig?.break_glass_active` directly.
- **Secret Masking vs Admin Integration API Keys:** `GET /api/settings`, `GET /api/settings/ciam-sso`, and `GET /api/settings/ai` mask credential secrets (`ciam_client_secret`, `ai_api_key`, `smtp_password`, `sap_password`, `ad_secret_key`, `telegram_bot_token`), and `PUT` / test handlers ignore masked values containing `****` or `...`. Integration keys (`management_api_key`, `qms_api_key`, `sap_ingest_token`) remain viewable/copyable for Admin users in `/admin/settings` per operational policy.
- **SSRF Allowlist Boundaries:** `url_guard.validate_outbound_url` always blocks cloud metadata (`169.254.0.0/16`, `metadata.google.internal`, `fd00:ec2::254`) and embedded credentials. Intranet LAN IPs (`allow_private_intranet=True`) are permitted only for AD Gateway, SAP REST API, and Ollama/Custom LLM endpoints; Telegram API enforces `https://api.telegram.org`.

## 3. Pre-Commit Checklist ("No Doc, No Done")

- [ ] No plaintext passwords, API keys, client secrets, or tokens in `docs/blueprint/*.md` or source code.
- [ ] Any new/changed router, model, service, or auth flow is reflected in `docs/blueprint/*.md`.
- [ ] Backend syntax (`python -m py_compile` + `ast.parse`) passes across `backend/app/**/*.py`.
- [ ] Frontend production build (`cd frontend; npm run build`) succeeds with zero TypeScript/Next.js errors.
