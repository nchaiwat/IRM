# 05 — Architecture Decisions & Gotchas (IRM)

## 1. Key Architecture Decision Records (ADRs)

1. **Mode A (Cloud Two-Way) Integration:** IRM runs behind Traefik/Nginx on a public domain (`irm.windowasia.com`), implementing Group A (Settings), Group B (OIDC PKCE + RFC 9700 `/auth/start` + Coordinated Idle Logout `v2.17.0`), Group C (Inbound SCIM-like Directory), Group F (3-Layer Bot Defense + HMAC Challenge `v2.16.0`), Group G (90-day local password rotation), Group H (Configurable per-app idle timeout), and Group I (In-app System Blueprint).
2. **Zero `.env` Dependency for CIAM & AI:** Runtime SSO, idle timeout, and AI settings live in PostgreSQL `system_settings` with in-memory invalidation so rotation/Break-Glass switches require zero container rebuilds.
3. **Pure Date Standard (`DATE` + `dd/mm/yyyy`):** Delivery dates (`estimate_date`, `due_date`, `po_date`) are stored as pure `DATE` in PostgreSQL (`datetime.date` in Python) and formatted directly from `YYYY-MM-DD` strings to `dd/mm/yyyy` without `new Date()` UTC day-shifts.
4. **One-Way SAP B1 & Append-Only Masters:** SAP B1 (`Report 8`) is read-only (`06:45 AM` + manual sync); `ItemMaster` and `SupplierMaster` never auto-delete rows and preserve user-configured `lead_time_days`, `notify_alert_days`, and `allow_over_delivery`.
5. **DDL Lock Timeout Isolation:** Startup schema migrations in `init_db.py` execute each `ALTER TABLE` inside its own transaction with `SET lock_timeout = '2s';` and `asyncio.wait_for(seed_data(), timeout=15.0)` to prevent startup hangs.

## 2. Operational Gotchas

- **FastAPI Route Precedence:** Literal routes (`/bulk-update`, `/login-challenge`, `/blueprint/export`, `/inbound-deliveries`) must be declared before parameterized routes (`/{item_id}`, `/{user_id}`) to prevent HTTP 422 errors.
- **FastAPI `Query()` Parameters:** Never pass `enum=` to `fastapi.Query(...)` (breaks Pydantic v2 boot); use string defaults with `description=`.
- **Proxy IP Extraction:** Always read `x-ciam-origin-ip` -> `x-origin-ip` -> `x-forwarded-for` (taking `.split(",")[0].strip()`) for M2M requests, and `cf-connecting-ip` -> `x-forwarded-for` -> `x-real-ip` for user requests. Background jobs fall back to `127.0.0.1 (SYSTEM)`.
- **Break-Glass Login Banner:** `/api/auth/sso/config` returns `sso_enabled: false` when `ciam_break_glass_active` is `true`, so frontend Break-Glass notices must check `ssoConfig?.break_glass_active` directly.
- **Secret Masking:** `GET /api/settings`, `GET /api/settings/ciam-sso`, and `GET /api/settings/ai` must always mask secrets (`ciam_client_secret`, `ai_api_key`), and `PUT` handlers must ignore masked values containing `****` or `...`.

## 3. Pre-Commit Checklist ("No Doc, No Done")

- [ ] No plaintext passwords, API keys, client secrets, or tokens in `docs/blueprint/*.md` or source code.
- [ ] Any new/changed router, model, service, or auth flow is reflected in `docs/blueprint/*.md`.
- [ ] Backend syntax (`python -m py_compile` + `ast.parse`) passes across `backend/app/**/*.py`.
- [ ] Frontend production build (`cd frontend; npm run build`) succeeds with zero TypeScript/Next.js errors.
