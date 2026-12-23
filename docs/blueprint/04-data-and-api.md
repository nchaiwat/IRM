# 04 — Data Model & API / RBAC Matrix (IRM)

## 1. Database Entity Relationship Diagram

```mermaid
erDiagram
    groups ||--o{ users : "has"
    groups ||--o{ auth_matrix : "has"
    menus ||--o{ auth_matrix : "governs"
    menus ||--o{ menus : "parent_id"
    users ||--o{ telegram_bind_tokens : "owns"
    po_headers ||--o{ po_items : "contains"
    po_items ||--o{ sub_items : "splits into"
    po_items ||--o{ po_item_audit_logs : "audits"

    users {
        int id PK
        string username UK
        string password_hash
        string full_name
        string email
        int group_id FK
        string allowed_item_groups
        boolean use_ad_auth
        boolean is_active
        timestamptz password_changed_at
        boolean must_change_password
        timestamptz last_login_at
    }
    groups {
        int id PK
        string name UK
        string allowed_item_groups
        string default_page
        boolean is_active
    }
    po_headers {
        int id PK
        string po_number UK
        date po_date
        string supplier_code
        string supplier_name
        string status
    }
    po_items {
        int id PK
        int po_header_id FK
        string item_code
        float quantity
        float remaining_qty
        date due_date
        date estimate_date
        string status
        string locked_by
        boolean is_new
    }
    sub_items {
        int id PK
        int po_item_id FK
        date estimate_date
        float quantity
    }
    supplier_portal_tokens {
        int id PK
        string token UK
        string supplier_code
        string po_number
        boolean is_submitted
        timestamptz expires_at
    }
    system_settings {
        int id PK
        string key UK
        text value
        string category
        string data_type
    }
    transaction_logs {
        int id PK
        string category
        string action
        string status
        string ip_address
        int event_id
        string severity
        string message
        text details
        string triggered_by
        timestamptz created_at
    }
```

## 2. Core API & Access Control Matrix

| Endpoint Group | Auth Mechanism | Allowed Roles / Guards |
| :--- | :--- | :--- |
| `GET /api/auth/sso/config`, `POST /api/auth/sso/authorize-url`, `POST /api/auth/sso/callback`, `GET /api/v1/auth/login-challenge`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout` | Public / Rate-Limited / HMAC Challenge | All users (Callback & Login protected by `spoke_rate_limiter`; callback verifies RS256 + `iss`/`aud`/`exp`) |
| `GET /api/auth/me`, `POST /api/auth/heartbeat`, `POST /api/auth/local/change-password`, `POST /api/ai/chat` | Bearer JWT (`get_current_user`) | Authenticated active users (checks Redis/memory idle timeout & session revocation) |
| `/api/dashboard/*`, `/api/operation/*`, `/api/calendar`, `/api/receiving-checklist/*`, `/api/items/*`, `/api/suppliers/*`, `/api/history/*` | Bearer JWT + `require_permission(menu_path, action)` | Scoped by `AuthMatrix` (`can_view`/`create`/`edit`/`delete`) & `allowed_item_groups` |
| `/api/settings/*`, `/api/auth/sso/break-glass-toggle`, `/api/sap/generate-agent-script`, `/api/sap/regenerate-ingest-token`, `/api/sap/sync-now`, `/api/telegram/webhook-info`, `/api/telegram/register-webhook`, `/api/telegram/delete-webhook` | Bearer JWT + `require_strict_admin` | Strictly `SUPER_ADMIN` / `ADMIN` only (`HTTP 403` for `AUDITOR`, `IT_HELPDESK`, and regular users per CIAM v2.20.0 Section 17.1) |
| `/api/users/*`, `/api/groups/*`, `/api/auth-matrix`, `/api/logs/*` | Bearer JWT + Admin Route Permission | Admin (`Admin` group or configured `AuthMatrix`) |
| `GET /api/ai/status` | Bearer JWT (`get_current_user`) | Authenticated users — returns only `{"enabled": bool}` (zero secrets/config) |
| `GET /api/v1/system/blueprint`, `GET /api/v1/system/blueprint/export` | Bearer JWT + `_require_blueprint_admin` | Strictly `admin` / `Admin` / `Super_Admin` / `Auditor` (`HTTP 403` otherwise) |
| `GET/POST /api/v1/directory/accounts`, `PATCH .../status` | `X-Management-API-Key` + IP Whitelist | Central IAM Server (`X-CIAM-Origin-IP` / `157.173.219.153`) |
| `GET /api/external/qms/inbound-deliveries` | `X-API-Key` / Bearer Token | QMS System (Pull-only) |
| `GET/POST /api/supplier-portal/token/{token}` | Cryptographic One-Time Token | External Suppliers (read-only/submit within active window) |

## 3. Complete API Inventory (OWASP API9:2023)

| Method | Path | Auth & Minimum Role | Status |
| :--- | :--- | :--- | :---: |
| `GET` | `/` | Public (Health / omits `docs` on Production) | `ACTIVE` |
| `GET` | `/api/health` | Public (Health check) | `ACTIVE` |
| `GET` | `/api/v1/auth/login-challenge` | Public (HMAC timing challenge) | `ACTIVE` |
| `GET` | `/api/auth/login-challenge` | Public (Legacy alias of `/api/v1/auth/login-challenge`) | `ACTIVE` |
| `POST` | `/api/auth/login` | Public + 3-Layer Bot Defense | `ACTIVE` |
| `POST` | `/api/auth/refresh` | Refresh JWT + `auth_aux_rate_limiter` | `ACTIVE` |
| `POST` | `/api/auth/heartbeat` | Bearer JWT (`get_current_user`) | `ACTIVE` |
| `POST` | `/api/auth/logout` | Public / Bearer JWT (revokes session) | `ACTIVE` |
| `GET` | `/api/auth/me` | Bearer JWT (`get_current_user`) | `ACTIVE` |
| `POST` | `/api/auth/local/change-password` | Bearer JWT (`get_current_user`) | `ACTIVE` |
| `GET` | `/api/auth/sso/config` | Public (returns `framework_version: 2.20.0`) | `ACTIVE` |
| `POST` | `/api/auth/sso/authorize-url` | Public + `auth_aux_rate_limiter` | `ACTIVE` |
| `POST` | `/api/auth/sso/callback` | Public + `spoke_rate_limiter` + OIDC RS256 | `ACTIVE` |
| `POST` | `/api/auth/sso/break-glass-toggle` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `GET` | `/api/v1/directory/accounts` | `X-Management-API-Key` + IP Whitelist | `ACTIVE` |
| `GET` | `/api/directory/accounts` | `X-Management-API-Key` + IP Whitelist (Fallback alias) | `ACTIVE` |
| `POST` | `/api/v1/directory/accounts` | `X-Management-API-Key` + IP Whitelist | `ACTIVE` |
| `POST` | `/api/directory/accounts` | `X-Management-API-Key` + IP Whitelist (Fallback alias) | `ACTIVE` |
| `PATCH` | `/api/v1/directory/accounts/{username}/status` | `X-Management-API-Key` + IP Whitelist | `ACTIVE` |
| `PATCH` | `/api/directory/accounts/{username}/status` | `X-Management-API-Key` + IP Whitelist (Fallback alias) | `ACTIVE` |
| `GET` | `/api/v1/system/blueprint` | Bearer JWT + Admin / Super_Admin / Auditor | `ACTIVE` |
| `GET` | `/api/system/blueprint` | Bearer JWT + Admin / Super_Admin / Auditor (Alias) | `ACTIVE` |
| `GET` | `/api/v1/system/blueprint/export` | Bearer JWT + Admin / Super_Admin / Auditor | `ACTIVE` |
| `GET` | `/api/system/blueprint/export` | Bearer JWT + Admin / Super_Admin / Auditor (Alias) | `ACTIVE` |
| `GET` | `/api/dashboard/analytics` | Bearer JWT + `/dashboard` (`view`) | `ACTIVE` |
| `GET` | `/api/operation` | Bearer JWT + `/operation` (`view`) + Item Group scope | `ACTIVE` |
| `POST` | `/api/operation/sync-sap` | Bearer JWT + `/operation` (`edit`) | `ACTIVE` |
| `PUT` | `/api/operation/{item_id}` | Bearer JWT + `/operation` (`edit`) + Item Group scope | `ACTIVE` |
| `PUT` | `/api/operation/sub-items/{sub_item_id}` | Bearer JWT + `/operation` (`edit`) + Item Group scope | `ACTIVE` |
| `DELETE` | `/api/operation/sub-items/{sub_item_id}` | Bearer JWT + `/operation` (`edit`) + Item Group scope | `ACTIVE` |
| `POST` | `/api/operation/{item_id}/accept-supplier` | Bearer JWT + `/operation` (`edit`) + Item Group scope | `ACTIVE` |
| `POST` | `/api/operation/{item_id}/confirm` | Bearer JWT + `/operation` (`edit`) + Item Group scope | `ACTIVE` |
| `POST` | `/api/operation/items/{item_id}/unlock` | Bearer JWT + `/operation` (`edit`) + Item Group scope | `ACTIVE` |
| `GET` | `/api/operation/items/{item_id}/portal-link` | Bearer JWT + `/operation` (`edit`) + Item Group scope | `ACTIVE` |
| `GET` | `/api/operation/items/{item_id}/audit-logs` | Bearer JWT + `/operation` (`view`) + Item Group scope | `ACTIVE` |
| `POST` | `/api/operation/items/{item_id}/lock` | Bearer JWT + `/operation` (`edit`) + Item Group scope | `ACTIVE` |
| `GET` | `/api/calendar` | Bearer JWT + `/calendar` (`view`) + Item Group scope | `ACTIVE` |
| `GET` | `/api/receiving-checklist/item-groups` | Bearer JWT + `/receiving-checklist` (`view`) | `ACTIVE` |
| `GET` | `/api/receiving-checklist` | Bearer JWT + `/receiving-checklist` (`view`) | `ACTIVE` |
| `GET` | `/api/items` | Bearer JWT + `/items` (`view`) | `ACTIVE` |
| `POST` | `/api/items` | Bearer JWT + `/items` (`create`) | `ACTIVE` |
| `POST` / `PUT` | `/api/items/bulk-update` | Bearer JWT + `/items` (`edit`) | `ACTIVE` |
| `PUT` | `/api/items/{item_id}` | Bearer JWT + `/items` (`edit`) | `ACTIVE` |
| `POST` | `/api/items/{item_id}/accept` | Bearer JWT + `/items` (`edit`) | `ACTIVE` |
| `GET` | `/api/suppliers` | Bearer JWT + `/suppliers` (`view`) | `ACTIVE` |
| `POST` | `/api/suppliers` | Bearer JWT + `/suppliers` (`create`) | `ACTIVE` |
| `POST` / `PUT` | `/api/suppliers/bulk-update` | Bearer JWT + `/suppliers` (`edit`) | `ACTIVE` |
| `POST` | `/api/suppliers/send-all-portal-emails` | Bearer JWT + `/suppliers` (`edit`) + `notification_rate_limiter` | `ACTIVE` |
| `PUT` | `/api/suppliers/{supplier_id}` | Bearer JWT + `/suppliers` (`edit`) | `ACTIVE` |
| `POST` / `PUT` | `/api/suppliers/{supplier_id}/accept` | Bearer JWT + `/suppliers` (`edit`) | `ACTIVE` |
| `POST` | `/api/suppliers/{supplier_id}/token` | Bearer JWT + `/suppliers` (`edit`) | `ACTIVE` |
| `POST` | `/api/suppliers/{supplier_id}/send-portal-email` | Bearer JWT + `/suppliers` (`edit`) + `notification_rate_limiter` | `ACTIVE` |
| `GET` | `/api/supplier-portal/token/{token}` | Cryptographic `SupplierPortalToken` + `portal_rate_limiter` | `ACTIVE` |
| `POST` | `/api/supplier-portal/token/{token}/submit` | Cryptographic `SupplierPortalToken` + Ownership + `portal_rate_limiter` | `ACTIVE` |
| `GET` | `/api/history` | Bearer JWT + `/history` (`view`) + Item Group scope | `ACTIVE` |
| `GET` | `/api/history/items/{item_id}/audit-logs` | Bearer JWT + `/history` (`view`) + Item Group scope | `ACTIVE` |
| `POST` | `/api/sap/inbound-push` | `X-IRM-Ingest-Key` / Bearer (constant-time compare) | `ACTIVE` |
| `GET` | `/api/sap/generate-agent-script` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `POST` | `/api/sap/regenerate-ingest-token` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `POST` | `/api/sap/sync-now` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `GET` | `/api/external/qms/inbound-deliveries` | `X-API-Key` / Bearer (constant-time compare) | `ACTIVE` |
| `GET` | `/api/users` | Bearer JWT + `/admin/users` (`view`) | `ACTIVE` |
| `POST` | `/api/users` | Bearer JWT + `/admin/users` (`create`) | `ACTIVE` |
| `POST` | `/api/users/me/telegram-bind-token` | Bearer JWT (`get_current_user`) | `ACTIVE` |
| `POST` | `/api/users/telegram-bind-status` | Bearer JWT + Token Ownership (`user_id` or Admin) | `ACTIVE` |
| `GET` | `/api/users/telegram-bind-status` | Bearer JWT + `X-Bind-Token` Header + Ownership | `ACTIVE` |
| `POST` | `/api/users/me/test-telegram` | Bearer JWT + `notification_rate_limiter` | `ACTIVE` |
| `GET` | `/api/users/{user_id}` | Bearer JWT + `/admin/users` (`view`) | `ACTIVE` |
| `PUT` | `/api/users/{user_id}` | Bearer JWT + `/admin/users` (`edit`) | `ACTIVE` |
| `DELETE` | `/api/users/{user_id}` | Bearer JWT + `/admin/users` (`delete`) | `ACTIVE` |
| `POST` | `/api/users/{user_id}/reset-password` | Bearer JWT + `/admin/users` (`edit`) | `ACTIVE` |
| `POST` | `/api/users/{user_id}/test-telegram` | Bearer JWT + `/admin/users` (`edit`) + `notification_rate_limiter` | `ACTIVE` |
| `POST` | `/api/users/{user_id}/telegram-bind-token` | Bearer JWT + `/admin/users` (`edit`) | `ACTIVE` |
| `GET` | `/api/groups` | Bearer JWT + (`/admin/groups` OR `/admin/users` `view`) | `ACTIVE` |
| `POST` | `/api/groups` | Bearer JWT + `/admin/groups` (`create`) | `ACTIVE` |
| `PUT` | `/api/groups/{group_id}` | Bearer JWT + `/admin/groups` (`edit`) | `ACTIVE` |
| `DELETE` | `/api/groups/{group_id}` | Bearer JWT + `/admin/groups` (`delete`) | `ACTIVE` |
| `GET` | `/api/menus` | Bearer JWT (`get_current_user`) | `ACTIVE` |
| `GET` / `PUT` | `/api/auth-matrix` | Bearer JWT + `/admin/auth-matrix` (`view` / `edit`) | `ACTIVE` |
| `GET` | `/api/settings` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `PUT` | `/api/settings` | Bearer JWT + `require_strict_admin` + SSRF URL validation | `ACTIVE` |
| `POST` | `/api/settings/sync-sap` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `POST` | `/api/settings/test-email` | Bearer JWT + `require_strict_admin` + `notification_rate_limiter` | `ACTIVE` |
| `POST` | `/api/settings/test-pu-remind-email` | Bearer JWT + `require_strict_admin` + `notification_rate_limiter` | `ACTIVE` |
| `POST` | `/api/settings/send-pu-remind-email-now` | Bearer JWT + `require_strict_admin` + `notification_rate_limiter` | `ACTIVE` |
| `POST` | `/api/settings/purge-old-logs` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `POST` | `/api/settings/test-telegram-group` | Bearer JWT + `require_strict_admin` + `notification_rate_limiter` | `ACTIVE` |
| `POST` | `/api/settings/test-telegram-morning-summary` | Bearer JWT + `require_strict_admin` + `notification_rate_limiter` | `ACTIVE` |
| `POST` | `/api/settings/test-telegram-inbound-dm` | Bearer JWT + `require_strict_admin` + `notification_rate_limiter` | `ACTIVE` |
| `POST` | `/api/settings/test-sap-connection` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `POST` | `/api/settings/test-ad-connection` | Bearer JWT + `require_strict_admin` + SSRF URL validation | `ACTIVE` |
| `POST` | `/api/settings/regenerate-management-api-key` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `GET` | `/api/settings/external-api-status` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `POST` | `/api/settings/regenerate-qms-api-key` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `GET` / `PUT` | `/api/settings/ciam-sso` | Bearer JWT + `require_strict_admin` + SSRF validation | `ACTIVE` |
| `POST` | `/api/settings/ciam-sso/test-connection` | Bearer JWT + `require_strict_admin` + SSRF validation | `ACTIVE` |
| `POST` | `/api/settings/ciam-sso/test-log-ingest` | Bearer JWT + `require_strict_admin` + SSRF validation | `ACTIVE` |
| `GET` | `/api/ai/status` | Bearer JWT (`get_current_user`, returns only `enabled`) | `ACTIVE` |
| `GET` / `PUT` | `/api/settings/ai` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `POST` | `/api/settings/ai/test` | Bearer JWT + `require_strict_admin` + SSRF validation | `ACTIVE` |
| `POST` | `/api/ai/chat` | Bearer JWT + `ai_chat_rate_limiter` + Read-Only/DLP Guard | `ACTIVE` |
| `GET` | `/api/logs` | Bearer JWT + `/admin/logs` (`view`) (`page_size <= 100`, `event_id`, `severity`) | `ACTIVE` |
| `GET` | `/api/logs/export` | Bearer JWT + `/admin/logs` (`view`) (`format=csv\|json\|cef`, declared before `/{log_id}`) | `ACTIVE` |
| `GET` | `/api/logs/summary` | Bearer JWT + `/admin/logs` (`view`) | `ACTIVE` |
| `GET` | `/api/logs/{log_id}` | Bearer JWT + `/admin/logs` (`view`) | `ACTIVE` |
| `POST` | `/api/logs/trigger-qms-export` | Bearer JWT + `/admin/logs` (`edit`) + SSRF validation | `DEPRECATED` |
| `POST` | `/api/telegram/webhook` | Public Telegram Bot Webhook | `ACTIVE` |
| `GET` | `/api/telegram/webhook-info` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `POST` | `/api/telegram/register-webhook` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
| `POST` | `/api/telegram/delete-webhook` | Bearer JWT + `require_strict_admin` | `ACTIVE` |
