# 01 — System Architecture (IRM)

> **Application:** IRM (Incoming Raw Material Management System)  
> **Organization:** Window Asia Public Company Limited  
> **Integration Mode:** Mode A (Cloud Two-Way) · **CIAM Framework:** `v2.20.0` (Strict Admin-Only Settings, Windows-Aligned Event IDs, Centralized Spoke Log Ingestion & OWASP API Security Top 10 - 2023)

## 1. Tech Stack & Runtime Services

| Layer / Container | Technology | Internal Port | Purpose |
| :--- | :--- | :---: | :--- |
| Reverse Proxy (`irm-nginx`) | Nginx Alpine + Traefik (`traefik-proxy`) | `80` (TLS via Traefik `443`) | HTTPS termination (`irm.windowasia.com`), enforces `client_max_body_size 10m` & security headers (`nosniff`, `DENY`, `Referrer-Policy`), blocks `/docs`/`/redoc`/`/openapi.json` (404), routes `/api` to `irm-backend` and `/` to `irm-frontend` |
| Frontend (`irm-frontend`) | Next.js 15 (`react` 19, TypeScript, Tailwind CSS) | `3000` (container) / `3001` (dev) | Dashboard UI, Supplier Portal (`/supplier/portal/[token]`), OIDC Launch & Callback, Admin Console |
| Backend (`irm-backend`) | Python 3.11 + FastAPI + SQLAlchemy Async + APScheduler | `8000` | REST APIs, OIDC/PKCE SSO, Central IAM SCIM-like M2M, QMS Pull API, AI Copilot, Cron Scheduler |
| Database (`irm-db`) | PostgreSQL 16 Alpine | `5432` | Core relational persistence (`irm` database) |
| Cache (`irm-redis`) | Redis 7 Alpine | `6379` | Session activity tracking (`last_activity_at`, `revoked_at`) with in-memory fallback |

## 2. System Topology (Mermaid)

```mermaid
flowchart TD
    User["User / Admin Browser"] -->|"HTTPS 443"| Traefik["Traefik + irm-nginx (:80)"]
    Supplier["External Supplier Browser"] -->|"HTTPS 443 (/supplier/portal/token)"| Traefik
    CIAM["Central IAM (ciam.windowasia.com)"] -->|"OIDC RS256 / M2M SCIM"| Traefik
    QMS["QMS System"] -->|"GET /api/external/qms/inbound-deliveries"| Traefik
    SAPAgent["On-Prem SAP Sync Agent"] -->|"POST /api/sap/inbound-push"| Traefik

    Traefik -->|"/"| FE["irm-frontend (Next.js :3000)"]
    Traefik -->|"/api/*"| BE["irm-backend (FastAPI :8000)"]

    BE -->|"SQLAlchemy Async"| DB[("irm-db PostgreSQL :5432")]
    BE -->|"Activity & Revocation"| Redis[("irm-redis :6379")]
    BE -->|"OIDC Token & JWKS / Logout"| CIAM
    BE -->|"POST /api/v1/logs/ingest (Best-Effort)"| CIAM
    BE -->|"Break-Glass AD Failover"| ADGW["AD Gateway (:3100)"]
    BE -->|"Report 8 Read-Only (pymssql)"| SAP["SAP Business One SQL (:1433)"]
    BE -->|"SMTP / Telegram Bot API"| Notify["SMTP & Telegram Notifications"]
```

## 3. External Dependencies & Configuration Keys (Zero Secrets)

All integration credentials and runtime switches are stored dynamically in `system_settings` (not hardcoded in `.env` for CIAM/AI):

- **Database & JWT Env Vars:** `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `REDIS_HOST`, `REDIS_PORT`, `JWT_SECRET_KEY`, `APP_BASE_URL`, `BACKEND_URL`, `FRONTEND_URL`
- **Central IAM (`central_iam`):** `ciam_base_url`, `ciam_client_id`, `ciam_client_secret`, `ciam_sso_enabled`, `ciam_log_shipping_enabled`, `ciam_break_glass_active`, `ciam_ad_gateway_url`, `ciam_auto_provision_group`, `ciam_session_ttl_minutes`, `ciam_idle_timeout_minutes`, `ciam_idle_warning_seconds`, `ciam_allowed_ips`
- **Directory M2M (`integration`):** `management_api_key`, `management_allowed_ips`, `qms_api_key`
- **SAP B1 (`sap`):** `sap_host`, `sap_port`, `sap_database`, `sap_user`, `sap_password`, `sap_ingest_token`
- **AI Copilot (`ai_copilot`):** `ai_copilot_enabled`, `ai_provider`, `ai_model`, `ai_api_key`, `ai_base_url`, `ai_system_prompt`, `ai_allow_mcp_tools`
- **Notifications (`smtp`, `telegram`):** `smtp_host`, `smtp_port`, `smtp_user`, `smtp_password`, `smtp_use_tls`, `telegram_bot_token`, `telegram_group_id`
