# 📌 IRM System — HANDOFF & PROGRESS LOG

> **วันที่บันทึก:** 23 ธันวาคม 2026 (20:50 น.)  
> **สถานะโครงการ:** Ready to Deploy at Central IAM Specification v2.20.0 (`https://irm.windowasia.com`)  
> **Repository:** `https://github.com/nchaiwat/IRM` (Branch: `main`)  
> **Latest Code Commit:** `e212a13` (`feat(ciam): add CIAM log shipping toggle and test ingest button in System Settings`)  
> **Related Recent Commits:** `0503a52` (`feat(ciam): implement Enterprise CIAM Framework v2.20.0 compliance`), `1fb5f0d` (`fix(auth): enforce entry-origin-aware logout and strict local isolation (v2.19.0)`)  
> **VPS Hostinger Path:** `/var/www/Irm`  

---

## 🎯 1. ภาพรวมระบบ (System Overview)

ระบบ **IRM (Incoming Raw Material Management System)** ของบริษัท วินโดว์ เอเชีย จำกัด (มหาชน) ทำหน้าที่เชื่อมโยงข้อมูล PO วัตถุดิบ 7 กลุ่มหลักจาก **SAP Business One** ส่งต่อให้ Supplier ระบุวันส่งมอบผ่าน **Cryptographic Portal**, วางแผนนัดหมายลง **ปฏิทินส่งของ (Calendar)**, พิมพ์ใบตรวจรับสินค้าจริง (**Receiving Checklist**), แจ้งเตือนยอดวัตถุดิบเข้าประจำวันรายบุคคลผ่าน **Telegram Direct Message (DM)**, ส่งอีเมลสรุปงานและไฟล์แนบ Excel 2 Sheet ให้ทีมจัดซื้อ (**PU Reminder Email**), ส่งต่อข้อมูลให้ระบบ **QMS**, รองรับการยืนยันตัวตนระดับองค์กรผ่าน **Central IAM (OAuth2 / OIDC SSO)** พร้อม Break-Glass Mode, ระบบ **In-App AI Copilot & Read-Only MCP Tools (Enterprise Standard v2.8.0)** และมาตรฐานความปลอดภัยล่าสุดตาม **Central IAM Specification v2.20.0** (Strict Admin-Only Settings Visibility & RBAC, Windows-Aligned Numeric Event IDs & Severity, Centralized Non-Blocking Spoke-to-CIAM Log Ingestion, Expandable Audit Log Explorer & ECS 8.11/CEF Export, Entry-Origin-Aware Logout `v2.19.0`, OWASP API Security Top 10 - 2023 & ThaiCERT Hardening `v2.18.0`, Coordinated Cross-App Idle Timeout & `prompt=login`, Clock-Skew-Proof HMAC Bot Defense, Docs-as-Code Admin System Blueprint, Mandatory Transaction IP Logging, Local Account Provisioning, Least Privilege, 90-Day Local Password Policy และ RFC 9700 Seamless Launchpad)

---

## 🏗️ 2. สรุปความคืบหน้าและการพัฒนางานล่าสุด

### -3) 🔐 มาตรฐาน Central IAM Enterprise Specification v2.19.0 – v2.20.0 (23 ธันวาคม 2026)
* **Strict Admin-Only Settings Visibility & RBAC (หมวด K ข้อ 17.1 — v2.20.0):**
  * อัปเกรด `CIAM_FRAMEWORK_VERSION = "2.20.0"` ใน [`ciam_config_service.py`](file:///d:/Python/IRM/backend/app/services/ciam_config_service.py)
  * เพิ่ม `require_strict_admin` ใน [`dependencies.py`](file:///d:/Python/IRM/backend/app/dependencies.py) (อนุญาตเฉพาะ `SUPER_ADMIN` / `ADMIN`, ตอบ `HTTP 403` สำหรับ `AUDITOR`, `IT_HELPDESK`, `PU User`, `Viewer`) และนำไปล็อค [`settings.py`](file:///d:/Python/IRM/backend/app/routers/settings.py), [`ai_copilot.py`](file:///d:/Python/IRM/backend/app/routers/ai_copilot.py) (`/api/settings/ai*`), [`telegram.py`](file:///d:/Python/IRM/backend/app/routers/telegram.py) (webhook controls), [`sap.py`](file:///d:/Python/IRM/backend/app/routers/sap.py) (agent/token/sync), และ [`sso.py`](file:///d:/Python/IRM/backend/app/routers/sso.py) (`/break-glass-toggle`) โดยคงสิทธิ์ `Auditor` บน `/admin/settings/blueprint` และ `/api/v1/system/blueprint*` ไว้ตามหมวด I
  * เพิ่ม `GET /api/ai/status` ใน [`ai_copilot.py`](file:///d:/Python/IRM/backend/app/routers/ai_copilot.py) (คืนเฉพาะ `{"enabled": bool}`) และสลับ [`SpokeCopilotWidget.tsx`](file:///d:/Python/IRM/frontend/src/components/common/SpokeCopilotWidget.tsx) มาเรียกเส้นนี้ เพื่อให้พนักงานทั่วไปยังใช้ AI Copilot ได้โดยไม่แตะ `/api/settings/ai`
  * ซ่อน `/admin/settings` ใน [`menus.py`](file:///d:/Python/IRM/backend/app/routers/menus.py), บังคับ `false` ใน [`auth.py`](file:///d:/Python/IRM/backend/app/routers/auth.py) (`/me`) และ [`auth_matrix.py`](file:///d:/Python/IRM/backend/app/routers/auth_matrix.py), พร้อม Route Guard ก่อนยิง API ใน [`layout.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/layout.tsx) และ [`admin/settings/page.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/admin/settings/page.tsx)
* **Windows-Aligned Event ID Taxonomy, Non-Blocking Log Ingestion & SIEM Export (หมวด K ข้อ 17.2–17.5 — v2.20.0):**
  * เพิ่มคอลัมน์ `event_id INTEGER NULL` และ `severity VARCHAR(20) NOT NULL DEFAULT 'INFO'` พร้อม Index ใน [`transaction_log.py`](file:///d:/Python/IRM/backend/app/models/transaction_log.py), [`init_db.py`](file:///d:/Python/IRM/backend/app/init_db.py), และสคริปต์ [`add_ciam_v220_schema.py`](file:///d:/Python/IRM/backend/app/migrations/add_ciam_v220_schema.py)
  * สร้าง [`event_taxonomy.py`](file:///d:/Python/IRM/backend/app/services/event_taxonomy.py) แปลง `(category, action, status)` เป็น Windows Security Event IDs (`4624`–`4740`, `5105`, `5301`, `5601`–`5603`) + `severity` + `redact_sensitive_data()` และเติม Audit Logs ที่ขาดใน `users.py` (`4720`/`4722`/`4724`/`4725`/`4728`), `settings.py` (`4719`), `sap.py` (`4719`), และ `auth_matrix.py` (`4728`)
  * สร้าง [`ciam_log_shipper.py`](file:///d:/Python/IRM/backend/app/services/ciam_log_shipper.py) ส่งเหตุการณ์ความปลอดภัยแบบ Non-blocking Best-Effort (`asyncio.create_task`, `timeout=2.5s`, `follow_redirects=False`, SSRF-guarded, `external_event_id: "irm-tx-{id}"`, Redacted Details) ไปยัง `POST {ciam_base_url}/api/v1/logs/ingest` พร้อมสวิตช์เปิด/ปิด `ciam_log_shipping_enabled` และปุ่มทดสอบ **`[ ทดสอบส่ง Log ]`** (`POST /api/settings/ciam-sso/test-log-ingest`, Event ID `5504`) ใน **System Setting → 6. Central IAM SSO** (ใช้ `ciam_base_url` และ `management_api_key` ที่มีอยู่แล้วใน `system_settings`)
  * อัปเกรด [`logs.py`](file:///d:/Python/IRM/backend/app/routers/logs.py) (Filter `event_id`/`severity` + `GET /api/logs/export?format=csv|json|cef` วางก่อน `/{log_id}`) และ [`admin/logs/page.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/admin/logs/page.tsx) (Expandable Row Drawer + Filter `Event ID`/`Severity` + Export `CSV` / `JSON (ECS)` / `CEF`)
* **Entry-Origin-Aware Logout & Strict Local Isolation (v2.19.0 — Commit `1fb5f0d`):**
  * แยก 3 กรณี Logout ชัดเจน (`local` → Spoke `/login` เท่านั้น, `sso/direct` → CIAM `full_logout=1` แล้วกลับ Spoke `/login`, `sso/portal` → CIAM `return_to_portal=1`) ใน [`auth-context.tsx`](file:///d:/Python/IRM/frontend/src/lib/auth-context.tsx) และ [`idle-logout.ts`](file:///d:/Python/IRM/frontend/src/lib/idle-logout.ts)

### -2) 🛡️ มาตรฐาน Central IAM Enterprise Specification v2.18.0 — OWASP API Security Top 10 (2023) & ThaiCERT (14 ธันวาคม 2026)
* **BOLA / BFLA / BOPLA Hardening (API1, API3, API5):**
  * อัปเกรด `CIAM_FRAMEWORK_VERSION = "2.18.0"` ใน [`ciam_config_service.py`](file:///d:/Python/IRM/backend/app/services/ciam_config_service.py)
  * เพิ่ม Auditor Read-Only Guard (`403 Forbidden` สำหรับ `create`/`edit`/`delete`) และ `require_any_permission` ใน [`dependencies.py`](file:///d:/Python/IRM/backend/app/dependencies.py)
  * เพิ่มการตรวจสอบ `require_permission` และ Item-Group Ownership (`_assert_item_group_access`) ใน [`operation.py`](file:///d:/Python/IRM/backend/app/routers/operation.py) และ [`history.py`](file:///d:/Python/IRM/backend/app/routers/history.py), ใส่ `require_any_permission`/`require_permission` ใน [`groups.py`](file:///d:/Python/IRM/backend/app/routers/groups.py) และ [`sap.py`](file:///d:/Python/IRM/backend/app/routers/sap.py)
  * [`supplier_portal.py`](file:///d:/Python/IRM/backend/app/routers/supplier_portal.py): ตัด `supplier_code` Fallback ออก (บังคับ `SupplierPortalToken` เท่านั้น), ตรวจ Ownership (`supplier_code`/`po_number`) ทุก `item_id` ใน `/submit`, และแก้บั๊ก `is_single_po`
  * [`settings.py`](file:///d:/Python/IRM/backend/app/routers/settings.py): เพิ่มการ Mask รหัสผ่าน (`smtp_password`, `sap_password`, `ad_secret_key`, `telegram_bot_token`) ใน `GET /api/settings` และกันเขียนทับ/ทดสอบด้วยค่า Mask (คง `management_api_key`, `qms_api_key`, `sap_ingest_token` ให้ Admin กดดู/Copy ได้ตามนโยบาย)
* **Auth Hygiene, Scoped Rate Limiters & Pagination/Payload Caps (API2, API4, API6):**
  * ใช้ `secrets.compare_digest` และ `extract_client_ip` ใน [`qms_integration.py`](file:///d:/Python/IRM/backend/app/routers/qms_integration.py) และ [`sap.py`](file:///d:/Python/IRM/backend/app/routers/sap.py)
  * เพิ่ม `POST /api/users/telegram-bind-status` และปรับ [`TelegramSyncModal.tsx`](file:///d:/Python/IRM/frontend/src/components/common/TelegramSyncModal.tsx) ให้ส่ง Token ใน Body (ตัด `?token=` ออกจาก Query String)
  * เพิ่ม `auth_aux_rate_limiter`, `ai_chat_rate_limiter`, `notification_rate_limiter`, `portal_rate_limiter` ใน [`bot_defense.py`](file:///d:/Python/IRM/backend/app/utils/bot_defense.py) ครอบคลุม `/refresh`, `/sso/authorize-url`, `/ai/chat`, Email/Telegram, และ Supplier Portal
  * จำกัด Request Body (`2 MB` default, `10 MB` สำหรับ SAP Push / Bulk Import → HTTP `413`) ใน [`main.py`](file:///d:/Python/IRM/backend/app/main.py) และจำกัด `logs.py` `page_size <= 100` พร้อม Optional `limit` บน List Endpoints
* **SSRF Guard, No-Redirect Outbound HTTP & Production Hardening (API7, API8, API9, API10):**
  * สร้าง [`url_guard.py`](file:///d:/Python/IRM/backend/app/utils/url_guard.py) (`validate_outbound_url` + `NoRedirectHandler`) บล็อก Cloud Metadata / Link-Local (`169.254.0.0/16`, `metadata.google.internal`, `fd00:ec2::254`) และใส่ `follow_redirects=False` ทุกจุดใน [`ai_copilot_service.py`](file:///d:/Python/IRM/backend/app/services/ai_copilot_service.py), [`ad_service.py`](file:///d:/Python/IRM/backend/app/services/ad_service.py), [`telegram_service.py`](file:///d:/Python/IRM/backend/app/services/telegram_service.py), [`sap_service.py`](file:///d:/Python/IRM/backend/app/services/sap_service.py), [`ciam_sso_client.py`](file:///d:/Python/IRM/backend/app/services/ciam_sso_client.py), [`ciam_config_service.py`](file:///d:/Python/IRM/backend/app/services/ciam_config_service.py), [`telegram.py`](file:///d:/Python/IRM/backend/app/routers/telegram.py), [`logs.py`](file:///d:/Python/IRM/backend/app/routers/logs.py)
  * ปิด `/docs`, `/redoc`, `/openapi.json` บน Production ใน [`main.py`](file:///d:/Python/IRM/backend/app/main.py) (เมื่อ `APP_ENV=production` ใน [`docker-compose.yml`](file:///d:/Python/IRM/docker-compose.yml)) และ [`nginx.conf`](file:///d:/Python/IRM/nginx/nginx.conf), จำกัด CORS Production, เพิ่ม Security Headers (`nosniff`, `DENY`, `Referrer-Policy`), ซ่อน Stack Trace ใน Error 500, และขึ้นทะเบียน API Inventory ครบทุก Endpoint ใน [`04-data-and-api.md`](file:///d:/Python/IRM/docs/blueprint/04-data-and-api.md)

### -1) 🔐 มาตรฐาน Central IAM Enterprise Specification v2.16.0 – v2.17.0 (11 ธันวาคม 2026)
* **Coordinated Cross-App Idle Timeout & Mandatory `prompt=login` (หมวด H — v2.17.0):**
  * อัปเกรด `CIAM_FRAMEWORK_VERSION = "2.17.0"` ใน [`ciam_config_service.py`](file:///d:/Python/IRM/backend/app/services/ciam_config_service.py)
  * เพิ่มการรองรับ `prompt` และ `reason` ใน [`sso.py`](file:///d:/Python/IRM/backend/app/routers/sso.py) และ [`ciam_sso_client.py`](file:///d:/Python/IRM/backend/app/services/ciam_sso_client.py) พร้อมบังคับตรวจสอบ OIDC `issuer` (`verify_iss: True`) ใน `verify_id_token`
  * เพิ่ม [`idle-logout.ts`](file:///d:/Python/IRM/frontend/src/lib/idle-logout.ts) (`triggerCoordinatedIdleLogout`) เชื่อมใน [`layout.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/layout.tsx) และ [`api.ts`](file:///d:/Python/IRM/frontend/src/lib/api.ts): เมื่อเกิด `idle_timeout` จะล้างเซสชันฝั่ง IRM, ยิง `POST /api/auth/logout?reason=idle_timeout`, และ Redirect ผ่าน `{ciam_base_url}/api/v1/oauth/logout?full_logout=1&reason=idle_timeout&post_logout_redirect_uri=...`
  * หน้า [`login/page.tsx`](file:///d:/Python/IRM/frontend/src/app/login/page.tsx) และ [`auth/start/page.tsx`](file:///d:/Python/IRM/frontend/src/app/auth/start/page.tsx) แนบ `prompt=login&reason=idle_timeout` เมื่อ Re-auth หลัง Idle Timeout และล้าง Flag ใน [`auth/callback/page.tsx`](file:///d:/Python/IRM/frontend/src/app/auth/callback/page.tsx) / [`auth-context.tsx`](file:///d:/Python/IRM/frontend/src/lib/auth-context.tsx)
* **Clock-Skew-Proof HMAC Bot Defense & Security Hardening (หมวด F — v2.16.0):**
  * เพิ่ม `create_login_challenge` / `verify_login_challenge` ใน [`bot_defense.py`](file:///d:/Python/IRM/backend/app/utils/bot_defense.py) และ Endpoint `GET /api/v1/auth/login-challenge` (และ `/api/auth/login-challenge`) ใน [`auth.py`](file:///d:/Python/IRM/backend/app/routers/auth.py)
  * หน้า [`login/page.tsx`](file:///d:/Python/IRM/frontend/src/app/login/page.tsx) ใช้ `login_challenge` + `performance.now()` Fallback + Auto-Refresh เมื่อได้ `X-Challenge-Expired: 1`, เพิ่ม `autoComplete="username"` / `"current-password"`, และแก้ไขเงื่อนไขแบนเนอร์ Break-Glass ให้แสดงเมื่อ `ssoConfig?.break_glass_active`
  * เพิ่ม `spoke_rate_limiter` บน `POST /api/auth/sso/callback` ใน [`sso.py`](file:///d:/Python/IRM/backend/app/routers/sso.py), เพิ่ม Audit Log `BG-02` (`security_break_glass` / `fallback_ad_login`) ใน [`auth.py`](file:///d:/Python/IRM/backend/app/routers/auth.py), และ Mask Encrypted/Secret Keys ใน `GET /api/settings` ([`settings.py`](file:///d:/Python/IRM/backend/app/routers/settings.py))
* **Mandatory In-App System Blueprint & Docs-as-Code (หมวด I — v2.16.0):**
  * จัดทำเอกสาร `docs/blueprint/01-architecture.md` ถึง `05-decisions-and-gotchas.md` (Zero Secrets + Mermaid) และ Mount `./docs/blueprint:/app/docs/blueprint:ro` ใน [`docker-compose.yml`](file:///d:/Python/IRM/docker-compose.yml) / [`docker-compose.prod.yml`](file:///d:/Python/IRM/docker-compose.prod.yml)
  * เพิ่ม Admin/Auditor-Only API `GET /api/v1/system/blueprint` และ `/export` ใน [`system_blueprint.py`](file:///d:/Python/IRM/backend/app/routers/system_blueprint.py) พร้อม Audit Log `VIEW_SYSTEM_BLUEPRINT` / `EXPORT_SYSTEM_BLUEPRINT`
  * เพิ่มหน้า [`admin/settings/blueprint/page.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/admin/settings/blueprint/page.tsx) + [`BlueprintMarkdownViewer.tsx`](file:///d:/Python/IRM/frontend/src/components/blueprint/BlueprintMarkdownViewer.tsx) (Mermaid, Search, Export `.md`, Print/PDF), ลิงก์จาก [`admin/settings/page.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/admin/settings/page.tsx), และกฎ "No Doc, No Done" ใน [`AGENTS.md`](file:///d:/Python/IRM/AGENTS.md)

### 0) 🚀 มาตรฐาน Central IAM Enterprise Specification v2.15.0 (27 พฤศจิกายน 2026)
* **Configurable Per-App Idle Session Timeout (หมวด H — v2.14.0 / v2.15.0):**
  * Seed คีย์ `ciam_idle_timeout_minutes` (default `30`, 5–480 นาที) และ `ciam_idle_warning_seconds` (default `60`, 15–300 วินาที) ใน `system_settings`
  * เพิ่ม [`session_activity_service.py`](file:///d:/Python/IRM/backend/app/services/session_activity_service.py) ติดตาม `last_activity_at` และ `revoked_at` ใน Redis พร้อม In-Memory Fallback
  * บังคับตรวจ Inactivity + Revocation ใน [`dependencies.py`](file:///d:/Python/IRM/backend/app/dependencies.py) (ส่ง `HTTP 401` + `X-Session-Expired: idle_timeout` + Audit Log `TO-01`) และใช้ `ciam_session_ttl_minutes` เป็น JWT Access Token TTL
  * เพิ่ม `POST /api/auth/heartbeat` และ `POST /api/auth/logout` ใน [`auth.py`](file:///d:/Python/IRM/backend/app/routers/auth.py)
  * ฝั่ง Frontend เพิ่ม Hook [`useIdleTimeout.ts`](file:///d:/Python/IRM/frontend/src/hooks/useIdleTimeout.ts), Modal แจ้งเตือนนับถอยหลัง [`IdleTimeoutWarningModal.tsx`](file:///d:/Python/IRM/frontend/src/components/common/IdleTimeoutWarningModal.tsx), Interceptor ตรวจ `x-session-expired` ใน [`api.ts`](file:///d:/Python/IRM/frontend/src/lib/api.ts), แบนเนอร์แจ้งเตือนบน [`login/page.tsx`](file:///d:/Python/IRM/frontend/src/app/login/page.tsx) และช่องตั้งค่าบน [`admin/settings/page.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/admin/settings/page.tsx)
* **Mandatory Audit Trail `ip_address` Logging (Section 2.2 & 4 — v2.15.0):**
  * เพิ่มคอลัมน์ `ip_address VARCHAR(50) NOT NULL` + Index `idx_trans_logs_ip` ใน [`transaction_log.py`](file:///d:/Python/IRM/backend/app/models/transaction_log.py), [`init_db.py`](file:///d:/Python/IRM/backend/app/init_db.py), และสคริปต์ [`add_ciam_v215_schema.py`](file:///d:/Python/IRM/backend/app/migrations/add_ciam_v215_schema.py)
  * เพิ่ม [`request_context.py`](file:///d:/Python/IRM/backend/app/utils/request_context.py) + Middleware ใน [`main.py`](file:///d:/Python/IRM/backend/app/main.py) สกัด Client IP ตัวแรกจาก Proxy Header และอัปเดต [`log_service.py`](file:///d:/Python/IRM/backend/app/services/log_service.py) ให้ใช้ `'127.0.0.1 (SYSTEM)'` สำหรับ Background Jobs เสมอ
  * แสดงผล ค้นหา และ Export CSV คอลัมน์ `Client IP` รวมถึง Badge `ciam_sso` / `security_break_glass` / `system_setting` ใน [`admin/logs/page.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/admin/logs/page.tsx)
* **Framework Version `2.15.0` Handshake, Group C Directory Fixes & Security Hardening (v2.11–v2.15):**
  * เพิ่ม `framework_version: "2.15.0"` และ Header `X-CIAM-Framework-Version: 2.15.0` ใน `GET /api/v1/directory/accounts` และ `GET /api/auth/sso/config`
  * [`central_management.py`](file:///d:/Python/IRM/backend/app/routers/central_management.py): รองรับ Fallback path `/api/directory/accounts`, แก้ `Query(..., alias="status")`, รองรับ `password` + `must_change_password` สำหรับ Local Account, แก้ Default Group Fallback เป็น `ciam_auto_provision_group` (`PU User` / `Viewer`) แทน `Admin` (Least Privilege), ป้องกันการระงับบัญชีฉุกเฉิน และ Revoke Session ทันทีเมื่อ Offboard
  * ล็อคสิทธิ์ Admin + แจ้งเตือน Telegram บน `/api/auth/sso/break-glass-toggle` ใน [`sso.py`](file:///d:/Python/IRM/backend/app/routers/sso.py) และปิดการส่ง Raw Secret ใน `GET /api/settings/ciam-sso` และ `GET /api/settings/ai`

### 1) 🔒 มาตรฐานความปลอดภัยรหัสผ่านบัญชีท้องถิ่น 90 วัน (หมวด G v2.12.0)
* **โมเดลผู้ใช้ & การย้ายฐานข้อมูล:**
  * เพิ่มคอลัมน์ `password_changed_at` (TIMESTAMPTZ) และ `must_change_password` (BOOLEAN) ในตาราง `users`
  * บรรจุลงใน DDL Migrations ของ [`init_db.py`](file:///d:/Python/IRM/backend/app/init_db.py) และสร้างสคริปต์ Standalone Migration [`add_password_policy_columns.py`](file:///d:/Python/IRM/backend/app/migrations/add_password_policy_columns.py)
* **Enterprise Password Complexity Engine ([`password_policy.py`](file:///d:/Python/IRM/backend/app/utils/password_policy.py)):**
  * ตรวจสอบความยาว 8 - 16 ตัวอักษร, พิมพ์ใหญ่ (A-Z) &ge; 1, พิมพ์เล็ก (a-z) &ge; 1, ตัวเลข (0-9) &ge; 1, อักขระพิเศษ (!@#$%^&*...) &ge; 1, และห้ามมี Username ปะปน
  * ตรวจสอบรอบอายุ 90 วัน: `(now - password_changed_at).days >= 90`
* **API Endpoints ([`auth.py`](file:///d:/Python/IRM/backend/app/routers/auth.py)):**
  * คำนวณสถานะและส่งคืน `must_change_password` และ `days_until_password_expiry` ใน `/api/auth/login` และ `/api/auth/me` สำหรับบัญชีที่ไม่ใช่ AD
  * เพิ่มเอนด์พอยต์ `POST /api/auth/local/change-password` สำหรับเปลี่ยนรหัสผ่าน บันทึก `password_changed_at = now`, เคลียร์ `must_change_password = false`, และบันทึก Audit Log ลง `transaction_logs`
* **Forced Modal Interception ([`ForcedPasswordChangeModal.tsx`](file:///d:/Python/IRM/frontend/src/components/common/ForcedPasswordChangeModal.tsx)):**
  * หน้าต่างแจ้งเตือนบังคับเปลี่ยนรหัสผ่านแบบไม่สามารถกดข้ามได้ พร้อม Real-time Checklist 6 ข้อ ติดตั้งใน [`layout.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/layout.tsx)

### 2) 🛡️ ระบบป้องกันบอทและ Brute-Force ภายในแอปพลิเคชัน 3 ชั้น (หมวด F v2.10.0)
* **Layer 1: Sliding-Window IP Rate Limiter ([`bot_defense.py`](file:///d:/Python/IRM/backend/app/utils/bot_defense.py)):**
  * กำหนดอัตรา 10 requests / 60 วินาที ต่อ Client IP พร้อมยกเว้น Corporate Whitelist (`127.0.0.1`, Docker Host, Central IAM VPS `157.173.219.153`, HQ IP `49.231.185.245`, สำนักงานสาขา `58.8.190.63`)
  * หากเกินกำหนดจะส่ง HTTP 429 Too Many Requests พร้อม Header `Retry-After` และบันทึก Log `ip_rate_limited`
* **Layer 2: Decoy Honeypot Trap:**
  * เพิ่มฟิลด์ดักบอทซ่อนสายตา `corporate_fax` และ `security_honey` ใน [`page.tsx`](file:///d:/Python/IRM/frontend/src/app/login/page.tsx)
  * Backend ตรวจจับและปฏิเสธด้วย HTTP 401 Silent Rejection ทันที พร้อมบันทึก Log `bot_honeypot_detected`
* **Layer 3: Submission Velocity Guard:**
  * ฝั่ง Frontend บันทึก Epoch Milliseconds เมื่อหน้าจอ Render เสร็จ (`form_render_ts`)
  * Backend ตรวจสอบระยะเวลากรอกฟอร์ม หากส่งเร็วกว่า 400ms จะถือเป็น Automated Bot Script และปฏิเสธด้วย HTTP 400 ทันที

### 3) 🚀 RFC 9700 Seamless SSO Initiation Bounce & Portal Launch Resilience (หมวด B.3)
* **Frontend Launch Endpoint ([`page.tsx`](file:///d:/Python/IRM/frontend/src/app/auth/start/page.tsx)):**
  * รองรับการเปิดแอป IRM จากการ์ดบน Central IAM Portal (`https://irm.windowasia.com/auth/start`)
  * ทำการสร้าง PKCE `code_verifier` และ `state` ผูกกับเบราว์เซอร์ แล้ว 302 Redirect ไปยัง CIAM เพื่อทำ Auto-Approval ในเวลา < 400ms ปลอดภัย 100% ตามมาตรฐาน RFC 9700
* **SSO Callback Resiliency ([`sso.py`](file:///d:/Python/IRM/backend/app/routers/sso.py) & [`callback/page.tsx`](file:///d:/Python/IRM/frontend/src/app/auth/callback/page.tsx)):**
  * ปรับ `code_verifier: Optional[str] = None` ใน `SsoCallbackRequest` และ Normalize whitespace / empty string เป็น `None`
  * Frontend ปรับส่ง `code_verifier: codeVerifier || undefined`
  * ติดตั้ง Axios Request Timeout 15 วินาที พร้อมแสดง UI แจ้งเตือนข้อผิดพลาดชัดเจนและปุ่ม `[ 🔄 ลองใหม่อีกครั้ง ]` และ `[ กลับหน้าล็อกอิน ]`

### 4) 🔍 การค้นพบ Root Cause และแก้ไขข้อผิดพลาดระหว่าง Deployment บน VPS
1. **TypeError: `Query(enum=...)` ใน `central_management.py` (Commit `07780a2`):**
   * **อาการ:** Uvicorn แครชตอนบูตระบบและวนลูป `Restarting (1)` ทำให้ Nginx ตอบกลับ `502 Bad Gateway` ทุก Endpoint ทั้ง Login ปกติและ SSO Callback
   * **สาเหตุ:** ใน FastAPI / Pydantic v2 `Query()` ไม่รองรับ parameter `enum=`
   * **วิธีแก้:** ปรับแก้ฟิลด์ `status_filter` เป็น `Query("all", description="Filter by account status: all, active, inactive")`
2. **DDL Isolation & Lock Timeout ป้องกัน Database Hang (`init_db.py`, Commit `9fa597a` & `493086f`):**
   * แยกคำสั่ง DDL Migration แต่ละรายการให้อยู่ใน Transaction อิสระของตัวเอง (`async with engine.begin()`)
   * เพิ่มคำสั่ง `SET lock_timeout = '2s';` ทุกคำสั่ง เพื่อป้องกันไม่ให้คำสั่ง `ALTER TABLE` ค้างรอคิว Lock ใน PostgreSQL
3. **Lifespan Startup Safeguard (`main.py`, Commit `9fa597a`):**
   * ครอบ `asyncio.wait_for(seed_data(), timeout=15.0)` ใน FastAPI lifespan เพื่อรับประกันว่า Uvicorn จะเปิดพอร์ต 8000 ให้บริการเสมอแม้กระบวนการเชื่อมต่อฐานข้อมูลภายนอกมี delay

### 5) 🛡️ มาตรฐานตรวจสอบ CIAM Origin IP (`157.173.219.153`) และ Audit Log (14 พฤศจิกายน 2026)
* **`central_management.py` (`verify_central_management_access`):**
  * อ่าน Origin IP ตามลำดับ `x-ciam-origin-ip` → `x-origin-ip` → `x-forwarded-for` (สกัด IP แรกด้วย `.split(",")[0].strip()`) พร้อมคง `network_ip` แยกไว้สำหรับกรณี API Key ไม่ถูกต้อง และอนุญาต `"157.173.219.153"` ใน `allowed_ips` เสมอ
* **`sso.py` (`handle_sso_callback`, `toggle_break_glass_mode`):**
  * ดึง `ciam_origin_ip` จาก OIDC Claims (`claims.get("ciam_origin_ip") or "157.173.219.153"`) มาบันทึกเป็น `ip` หลักใน `transaction_logs` (`auto_provision_user`, `account_deactivated`, `login_success`) และเก็บ IP เบราว์เซอร์จริงไว้ใน `details["browser_ip"]` ส่วน `toggle_break_glass_mode` อ่านผ่าน `_extract_request_ip(..., prefer_ciam_origin=True)`
* **`init_db.py`:**
  * ตั้งค่าเริ่มต้น `"157.173.219.153"` ให้ `management_allowed_ips` และ `ciam_allowed_ips` และเติม `"157.173.219.153"` อัตโนมัติหากมีรายการ Whitelist เดิมที่ขาด IP นี้

---

## 🗂️ 3. ลำดับเมนูที่เป็นทางการของระบบ (Official Menu Order)

1. **Dashboard** (`/dashboard`)
2. **Operation** (`/operation`)
3. **Calendar** (`/calendar`)
4. **Receiving Checklist** (`/receiving-checklist`)
5. **Item Master** (`/items`)
6. **Supplier Master** (`/suppliers`)
7. **History** (`/history`)
8. **System Blueprint** (`/system-blueprint`)
9. **Admin** (`/admin/settings`, `/admin/users`, `/admin/groups`, `/admin/auth-matrix`, `/admin/logs`)

---

## 📁 4. ไฟล์สำคัญที่ได้รับการปรับปรุงล่าสุด (Key Modified Files — v2.20.0 & Core)

| ไฟล์ที่แก้ไข / เพิ่มใหม่ | วัตถุประสงค์และการเปลี่ยนแปลงสำคัญ |
| :--- | :--- |
| [`backend/app/services/ciam_config_service.py`](file:///d:/Python/IRM/backend/app/services/ciam_config_service.py) | กำหนด `CIAM_FRAMEWORK_VERSION = "2.20.0"`, โหลด/แคชค่า `ciam_*` รวมถึง `ciam_log_shipping_enabled` จาก `system_settings` (Zero `.env`), และตรวจ SSRF + No-Redirect ใน `test_ciam_connection_sync` |
| [`backend/app/services/event_taxonomy.py`](file:///d:/Python/IRM/backend/app/services/event_taxonomy.py) | แมป `(category, action, status)` เป็นรหัสตัวเลข Windows Security Event IDs (`4624`–`4740`, `5105`, `5301`, `5601`–`5603`), `severity`, `redact_sensitive_data()` และ `should_ship_to_ciam()` |
| [`backend/app/services/ciam_log_shipper.py`](file:///d:/Python/IRM/backend/app/services/ciam_log_shipper.py) | ส่ง Security/Audit Logs แบบ Non-blocking Fire-and-Forget (`timeout=2.5s`, `follow_redirects=False`, SSRF-guarded) ไปยัง `POST {ciam_base_url}/api/v1/logs/ingest` พร้อม `test_ciam_log_ingest()` (Event ID `5504`) |
| [`backend/app/migrations/add_ciam_v220_schema.py`](file:///d:/Python/IRM/backend/app/migrations/add_ciam_v220_schema.py) | Standalone Migration เพิ่ม `transaction_logs.event_id` และ `severity` (`NOT NULL DEFAULT 'INFO'`) พร้อม Index `idx_trans_logs_event_id` และ `idx_trans_logs_severity` |
| [`backend/app/routers/ai_copilot.py`](file:///d:/Python/IRM/backend/app/routers/ai_copilot.py) | เพิ่ม `GET /api/ai/status` (`{"enabled": bool}`) สำหรับ `SpokeCopilotWidget` และล็อค `/api/settings/ai*` ด้วย `require_strict_admin` |
| [`backend/app/routers/logs.py`](file:///d:/Python/IRM/backend/app/routers/logs.py) | เพิ่ม Filter `event_id` / `severity` และ `GET /api/logs/export?format=csv\|json\|cef` (วางก่อน `/{log_id}`) ส่งออก CSV, Elastic Common Schema (`ECS 8.11 JSON`) และ `CEF:0` |
| [`frontend/src/components/common/SpokeCopilotWidget.tsx`](file:///d:/Python/IRM/frontend/src/components/common/SpokeCopilotWidget.tsx) | เปลี่ยนไปเช็คสถานะ Widget ผ่าน `GET /api/ai/status` เพื่อให้ผู้ใช้ทั่วไปใช้งาน AI Copilot ได้โดยไม่แตะ `/api/settings/ai` |
| [`backend/app/utils/url_guard.py`](file:///d:/Python/IRM/backend/app/utils/url_guard.py) | OWASP API7/API10 SSRF Guard (`validate_outbound_url`, `NoRedirectHandler`, `build_no_redirect_opener`) บล็อก Cloud Metadata / Link-Local และ Embedded Credentials |
| [`nginx/nginx.conf`](file:///d:/Python/IRM/nginx/nginx.conf) | บล็อก `/docs`, `/redoc`, `/openapi.json` (`404`), ตั้ง `client_max_body_size 10m`, และใส่ Security Headers (`nosniff`, `DENY`, `Referrer-Policy`) |
| [`frontend/src/components/common/TelegramSyncModal.tsx`](file:///d:/Python/IRM/frontend/src/components/common/TelegramSyncModal.tsx) | เปลี่ยนการ Poll สถานะผูก Telegram เป็น `POST /api/users/telegram-bind-status` ส่ง Token ใน Body แทน URL Query String |
| [`backend/app/services/ciam_sso_client.py`](file:///d:/Python/IRM/backend/app/services/ciam_sso_client.py) | รองรับ `prompt` / `reason` ใน `get_authorize_url()`, บังคับตรวจ `issuer` (`verify_iss: True`), และใช้ `build_no_redirect_opener()` |
| [`backend/app/routers/system_blueprint.py`](file:///d:/Python/IRM/backend/app/routers/system_blueprint.py) | Admin/Auditor-only API `GET /api/v1/system/blueprint` และ `/export` อ่าน `docs/blueprint/*.md` พร้อมบันทึก Audit Log |
| [`backend/app/utils/bot_defense.py`](file:///d:/Python/IRM/backend/app/utils/bot_defense.py) | 3-Layer Bot Defense + Scoped Rate Limiters (`auth_aux`, `ai_chat`, `notification`, `portal`) และ `enforce_rate_limit` |
| [`backend/app/services/session_activity_service.py`](file:///d:/Python/IRM/backend/app/services/session_activity_service.py) | ติดตาม `last_activity_at` และ `revoked_at` ใน Redis (พร้อม In-Memory Fallback) สำหรับ Idle Timeout & Instant Revocation |
| [`backend/app/utils/request_context.py`](file:///d:/Python/IRM/backend/app/utils/request_context.py) | ContextVar สกัด Client IP ตัวแรก (`X-Forwarded-For` / `X-Real-IP` / `CF-Connecting-IP`) ต่อ HTTP Request |
| [`backend/app/migrations/add_ciam_v215_schema.py`](file:///d:/Python/IRM/backend/app/migrations/add_ciam_v215_schema.py) | Migration เพิ่ม `transaction_logs.ip_address` (`NOT NULL`), Index `idx_trans_logs_ip`, และ Seed `ciam_idle_*` |
| [`backend/app/models/transaction_log.py`](file:///d:/Python/IRM/backend/app/models/transaction_log.py) | เพิ่มคอลัมน์ `ip_address VARCHAR(50) NOT NULL DEFAULT '127.0.0.1 (SYSTEM)'`, `event_id INTEGER NULL`, `severity VARCHAR(20) NOT NULL DEFAULT 'INFO'` และ Indexes |
| [`backend/app/services/log_service.py`](file:///d:/Python/IRM/backend/app/services/log_service.py) | บังคับบันทึก `ip_address`, `event_id`, `severity` ทุก Event (Client IP จริง หรือ `'127.0.0.1 (SYSTEM)'`) พร้อมส่งขึ้น Central IAM แบบ Non-blocking |
| [`backend/app/dependencies.py`](file:///d:/Python/IRM/backend/app/dependencies.py) | เพิ่ม `require_strict_admin` (ล็อค `/admin/settings` เฉพาะ `SUPER_ADMIN`/`ADMIN`), ตรวจ Idle Timeout & Revocation ใน `get_current_user` (`X-Session-Expired: idle_timeout` + Log `TO-01`) |
| [`backend/app/routers/central_management.py`](file:///d:/Python/IRM/backend/app/routers/central_management.py) | ส่ง `framework_version: "2.20.0"` + Header `X-CIAM-Framework-Version`, Fallback `/api/directory/accounts`, Local Password Provisioning, Least Privilege Group Fallback, Explicit Event ID `4722`/`4725`, และ Session Revoke เมื่อ Offboard |
| [`backend/app/routers/auth.py`](file:///d:/Python/IRM/backend/app/routers/auth.py) | `GET /api/v1/auth/login-challenge`, HMAC Timing Guard, `BG-02` (`fallback_ad_login`), JWT TTL `ciam_session_ttl_minutes`, `/heartbeat`, `/logout`, 90-Day Password Rotation, และบังคับซ่อน `/admin/settings` ใน `/me` สำหรับ non-Admin |
| [`backend/app/routers/sso.py`](file:///d:/Python/IRM/backend/app/routers/sso.py) | ส่ง `framework_version: "2.20.0"`, รองรับ `prompt`/`reason`, `spoke_rate_limiter` บน `/callback`, Case-insensitive Resolution, `require_strict_admin` + Telegram Alert บน `/break-glass-toggle` |
| [`backend/app/routers/settings.py`](file:///d:/Python/IRM/backend/app/routers/settings.py) | ล็อคทุก Endpoint ด้วย `require_strict_admin`, เพิ่ม `ciam_log_shipping_enabled` & `POST /api/settings/ciam-sso/test-log-ingest`, Mask Encrypted/Secret Keys ใน `GET /api/settings`, และบันทึก Audit Log `4719` |
| [`backend/app/init_db.py`](file:///d:/Python/IRM/backend/app/init_db.py) | DDL Migrations แยก Transaction พร้อม `SET lock_timeout = '2s';` และ Seed Keys |
| [`backend/app/main.py`](file:///d:/Python/IRM/backend/app/main.py) | ลงทะเบียน `auth_v1_router` และ `system_blueprint_router`, Middleware `capture_request_ip_context`, CORS `expose_headers` (`X-Challenge-Expired`, `X-Session-Expired`, `X-CIAM-Framework-Version`) |
| [`frontend/src/lib/idle-logout.ts`](file:///d:/Python/IRM/frontend/src/lib/idle-logout.ts) | `triggerCoordinatedIdleLogout()` ล้าง Token IRM + ยิง `/api/auth/logout?reason=idle_timeout` + Redirect ผ่าน CIAM `/api/v1/oauth/logout?full_logout=1&reason=idle_timeout` |
| [`frontend/src/hooks/useIdleTimeout.ts`](file:///d:/Python/IRM/frontend/src/hooks/useIdleTimeout.ts) | Hook ดักจับ User Activity (Throttle 1.5s) และซิงค์เวลาข้ามแท็บผ่าน `localStorage` |
| [`frontend/src/components/common/IdleTimeoutWarningModal.tsx`](file:///d:/Python/IRM/frontend/src/components/common/IdleTimeoutWarningModal.tsx) | Modal แจ้งเตือนนับถอยหลัง 60 วินาทีก่อนตัดเซสชัน พร้อมปุ่มขยายเวลาใช้งาน |
| [`frontend/src/app/(dashboard)/layout.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/layout.tsx) | เชื่อม `useIdleTimeout` + `triggerCoordinatedIdleLogout` + `IdleTimeoutWarningModal`, `ForcedPasswordChangeModal` และ Route Guard ล็อค `/admin/settings` เฉพาะ Admin (คงสิทธิ์ `Auditor` บน `/admin/settings/blueprint`) |
| [`frontend/src/app/(dashboard)/admin/logs/page.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/admin/logs/page.tsx) | เพิ่ม Filter & คอลัมน์ `Event ID` / `Severity`, Expandable Row Drawer ดู JSON Payload, คอลัมน์ `Client IP`, และ Export `CSV` / `JSON (ECS)` / `CEF` |
| [`frontend/src/app/(dashboard)/admin/settings/page.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/admin/settings/page.tsx) | Route Guard เฉพาะ Admin ก่อนยิง API, การ์ดสวิตช์ `ciam_log_shipping_enabled` + ปุ่ม **`[ ⚡ ทดสอบส่ง Log ]`** ใน Section 6, Idle Timeout, Masking Display และปุ่มลิงก์ `10. System Blueprint (Admin)` |
| [`frontend/src/app/(dashboard)/admin/settings/blueprint/page.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/admin/settings/blueprint/page.tsx) | หน้า Admin/Auditor System Blueprint (TOC, Search, Export `.md`, Print/PDF) |
| [`frontend/src/components/blueprint/BlueprintMarkdownViewer.tsx`](file:///d:/Python/IRM/frontend/src/components/blueprint/BlueprintMarkdownViewer.tsx) | Markdown + Dynamic Mermaid SVG Renderer สำหรับพิมพ์เขียวระบบ |
| [`frontend/src/app/login/page.tsx`](file:///d:/Python/IRM/frontend/src/app/login/page.tsx) | HMAC Challenge (`/api/v1/auth/login-challenge`) + `autoComplete`, แบนเนอร์ Break-Glass / `idle_timeout`, และแนบ `prompt=login&reason=idle_timeout` |
| [`docs/blueprint/01-architecture.md`](file:///d:/Python/IRM/docs/blueprint/01-architecture.md) – [`05-decisions-and-gotchas.md`](file:///d:/Python/IRM/docs/blueprint/05-decisions-and-gotchas.md) | เอกสาร Docs-as-Code 5 หมวด (Zero Secrets + Mermaid) พร้อม Mount เข้า `irm-backend` |
| [`AGENTS.md`](file:///d:/Python/IRM/AGENTS.md) | กฎ Session Startup (`docs/blueprint/*.md`) และ Post-Modification ("No Doc, No Done") |

---

## 🚀 5. คำสั่งอัปเดตและ Rebuild ระบบบน VPS Hostinger (`/var/www/Irm`)

*(หมายเหตุ: บน VPS ใช้ไฟล์ `-f docker-compose.yml`; หากมีการแก้ไฟล์ compose เฉพาะเครื่อง VPS ค้างอยู่ ให้ใช้ `git stash` เก็บไว้ก่อน `git pull`)*

```bash
cd /var/www/Irm
git pull origin main
docker compose -f docker-compose.yml build --no-cache irm-backend irm-frontend
docker compose -f docker-compose.yml up -d --force-recreate irm-backend irm-frontend irm-nginx
docker compose -f docker-compose.yml ps
docker compose -f docker-compose.yml logs irm-backend --tail 25
```

*(รัน Migration Schema `v2.20.0` แบบ Idempotent เพิ่มเติมได้ — ทั้งนี้ `init_db.py` จะรัน DDL เดียวกันให้อัตโนมัติตอนบูตด้วยเช่นกัน):*

```bash
docker exec -i irm-backend python -m app.migrations.add_ciam_v220_schema
```

*(กรณีติดตั้งบนฐานข้อมูลใหม่ครั้งแรกเท่านั้น: `docker exec -i irm-backend python -m app.migrations.add_ciam_v215_schema`)*

---

## 📌 6. Checkpoint สำหรับการเริ่มงานในครั้งหน้า (Next Session)

* **สถานะความพร้อมของโค้ดและ Production:**
  * Latest Code Commit: `e212a13` (`feat(ciam): add CIAM log shipping toggle and test ingest button in System Settings`) ต่อเนื่องจาก `0503a52` (`feat(ciam): implement Enterprise CIAM Framework v2.20.0 compliance`) และ `1fb5f0d` (`v2.19.0`) — ถูก Push ขึ้น GitHub `origin/main` เรียบร้อยแล้ว **(รอ Pull & Rebuild บน Production VPS)**
  * **Local Verification (23/12/2026):**
    * Backend: `python -m py_compile` และ `ast.parse` ผ่านสมบูรณ์ครบ `71/71` ไฟล์ใน `backend/app` พร้อมผ่านการตรวจสอบ `resolve_event_metadata` (ครบ 20 Event ID cases), `redact_sensitive_data`, ลำดับ Route `/api/logs/export` ก่อน `/{log_id}` และ `CIAM_FRAMEWORK_VERSION == '2.20.0'` (`ALL_CHECKS_PASSED`)
    * Zero-Secrets Check บน `docs/blueprint/*.md` ผ่านเรียบร้อย (ไม่พบ Secret/Password/Token จริง)
    * Frontend: `npm run build` สำเร็จครบ `21/21` Static Pages (0 errors)
* **Production Deploy & Browser Smoke Checks สำหรับครั้งหน้า:**
  1. Deploy โค้ดล่าสุด (`e212a13`) บน VPS `/var/www/Irm` และรัน Migration `add_ciam_v220_schema`
  2. กด **Ping / ซิงก์** ที่การ์ด IRM บน Central IAM (`/applications`) เพื่อยืนยัน Badge เวอร์ชันเปลี่ยนเป็น `v2.20.0` สีเขียว
  3. เข้า **Admin → System Setting → `6. Central IAM SSO`** ทดสอบปุ่ม **`[ ⚡ ทดสอบส่ง Log ]`** (Event ID `5504`) และสวิตช์ `ciam_log_shipping_enabled` ว่าขึ้นผลลัพธ์ `HTTP 200` / `201` พร้อม Latency และเห็นรายการในหน้า Audit Logs ของ Central IAM
  4. ตรวจสอบสิทธิ์ RBAC: บัญชีที่ไม่ใช่ Admin (`PU User`, `Viewer`, `Auditor`) ต้องโดน `403 Forbidden` บน `/api/settings*` และไม่เห็นเมนู `/admin/settings` ขณะที่ `Auditor` ยังเปิด `/admin/settings/blueprint` ได้ปกติ
  5. ตรวจสอบว่าพนักงานทั่วไป (`PU User` / `Viewer`) ยังเห็นและใช้งาน Floating **AI Copilot Widget** ได้ปกติผ่าน `GET /api/ai/status`
  6. ตรวจสอบหน้า **`/admin/logs`**: กรองตาม `Event ID` / `Severity`, คลิกขยายแถว (Expandable Row Drawer) ดู JSON Payload, และทดสอบ Export ทั้ง `CSV`, `JSON (ECS)` และ `CEF`
