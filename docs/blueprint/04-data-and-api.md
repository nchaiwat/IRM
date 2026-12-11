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
| `/api/settings/*`, `/api/auth/sso/break-glass-toggle`, `/api/users/*`, `/api/groups/*`, `/api/auth-matrix`, `/api/logs/*` | Bearer JWT + Admin Route Permission | Admin (`Admin` group or configured `AuthMatrix`) |
| `GET /api/v1/system/blueprint`, `GET /api/v1/system/blueprint/export` | Bearer JWT + `_require_blueprint_admin` | Strictly `admin` / `Admin` / `Super_Admin` / `Auditor` (`HTTP 403` otherwise) |
| `GET/POST /api/v1/directory/accounts`, `PATCH .../status` | `X-Management-API-Key` + IP Whitelist | Central IAM Server (`X-CIAM-Origin-IP` / `157.173.219.153`) |
| `GET /api/external/qms/inbound-deliveries` | `X-API-Key` / Bearer Token | QMS System (Pull-only) |
| `GET/POST /api/supplier-portal/token/{token}` | Cryptographic One-Time Token | External Suppliers (read-only/submit within active window) |
