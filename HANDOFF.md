# 📌 IRM System — HANDOFF & PROGRESS LOG

> **วันที่บันทึก:** 11 ธันวาคม 2026  
> **สถานะโครงการ:** Production-Ready, Central IAM Specification v2.17.0 Compliant (`https://irm.windowasia.com`)  
> **Repository:** `https://github.com/nchaiwat/IRM` (Branch: `main`)  
> **Latest Standard:** Enterprise CIAM Integration v2.17.0 (Coordinated SSO Idle Logout, `prompt=login`, Clock-Skew-Proof HMAC Bot Defense & Docs-as-Code Admin Blueprint)  
> **VPS Hostinger Path:** `/var/www/Irm`  

---

## 🎯 1. ภาพรวมระบบ (System Overview)

ระบบ **IRM (Incoming Raw Material Management System)** ของบริษัท วินโดว์ เอเชีย จำกัด (มหาชน) ทำหน้าที่เชื่อมโยงข้อมูล PO วัตถุดิบ 7 กลุ่มหลักจาก **SAP Business One** ส่งต่อให้ Supplier ระบุวันส่งมอบผ่าน **Cryptographic Portal**, วางแผนนัดหมายลง **ปฏิทินส่งของ (Calendar)**, พิมพ์ใบตรวจรับสินค้าจริง (**Receiving Checklist**), แจ้งเตือนยอดวัตถุดิบเข้าประจำวันรายบุคคลผ่าน **Telegram Direct Message (DM)**, ส่งอีเมลสรุปงานและไฟล์แนบ Excel 2 Sheet ให้ทีมจัดซื้อ (**PU Reminder Email**), ส่งต่อข้อมูลให้ระบบ **QMS**, รองรับการยืนยันตัวตนระดับองค์กรผ่าน **Central IAM (OAuth2 / OIDC SSO)** พร้อม Break-Glass Mode, ระบบ **In-App AI Copilot & Read-Only MCP Tools (Enterprise Standard v2.8.0)** และมาตรฐานความปลอดภัยล่าสุดตาม **Central IAM Specification v2.15.0** (Configurable Per-App Idle Session Timeout, Mandatory Transaction IP Logging, Framework Version `2.15.0` Handshake, Local Account Provisioning, Least Privilege, 90-Day Local Password Policy, In-App Bot Defense 3 ชั้น, RFC 9700 Seamless Launchpad)

---

## 🏗️ 2. สรุปความคืบหน้าและการพัฒนางานล่าสุด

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

## 📁 4. ไฟล์สำคัญที่ได้รับการปรับปรุงล่าสุด (Key Modified Files — v2.15.0 & Core)

| ไฟล์ที่แก้ไข / เพิ่มใหม่ | วัตถุประสงค์และการเปลี่ยนแปลงสำคัญ |
| :--- | :--- |
| [`backend/app/services/session_activity_service.py`](file:///d:/Python/IRM/backend/app/services/session_activity_service.py) | ติดตาม `last_activity_at` และ `revoked_at` ใน Redis (พร้อม In-Memory Fallback) สำหรับ Idle Timeout & Instant Revocation |
| [`backend/app/utils/request_context.py`](file:///d:/Python/IRM/backend/app/utils/request_context.py) | ContextVar สกัด Client IP ตัวแรก (`X-Forwarded-For` / `X-Real-IP` / `CF-Connecting-IP`) ต่อ HTTP Request |
| [`backend/app/migrations/add_ciam_v215_schema.py`](file:///d:/Python/IRM/backend/app/migrations/add_ciam_v215_schema.py) | Migration เพิ่ม `transaction_logs.ip_address` (`NOT NULL`), Index `idx_trans_logs_ip`, และ Seed `ciam_idle_*` |
| [`backend/app/models/transaction_log.py`](file:///d:/Python/IRM/backend/app/models/transaction_log.py) | เพิ่มคอลัมน์ `ip_address VARCHAR(50) NOT NULL DEFAULT '127.0.0.1 (SYSTEM)'` และ Index |
| [`backend/app/services/log_service.py`](file:///d:/Python/IRM/backend/app/services/log_service.py) | บังคับบันทึก `ip_address` ทุก Event (Client IP จริง หรือ `'127.0.0.1 (SYSTEM)'` สำหรับ Cron/Background Job) |
| [`backend/app/dependencies.py`](file:///d:/Python/IRM/backend/app/dependencies.py) | ตรวจสอบ Idle Timeout & Revocation ใน `get_current_user` (ตอบ 401 + `X-Session-Expired: idle_timeout` + Log `TO-01`) |
| [`backend/app/routers/central_management.py`](file:///d:/Python/IRM/backend/app/routers/central_management.py) | เพิ่ม `framework_version: "2.15.0"`, Header `X-CIAM-Framework-Version`, Fallback `/api/directory/accounts`, `alias="status"`, Local Password Provisioning, Least Privilege Group Fallback, และ Session Revoke เมื่อ Offboard |
| [`backend/app/routers/auth.py`](file:///d:/Python/IRM/backend/app/routers/auth.py) | ใช้ `ciam_session_ttl_minutes` เป็น JWT TTL, เพิ่ม `/api/auth/heartbeat`, `/api/auth/logout`, Bot Defense 3 ชั้น, และ 90-Day Password Rotation |
| [`backend/app/routers/sso.py`](file:///d:/Python/IRM/backend/app/routers/sso.py) | ส่ง `framework_version` / `idle_timeout_minutes` ใน `/config`, Case-insensitive Resolution, Admin Guard + Telegram Alert บน `/break-glass-toggle` |
| [`backend/app/routers/settings.py`](file:///d:/Python/IRM/backend/app/routers/settings.py) | จัดการค่า `ciam_idle_timeout_minutes` / `ciam_idle_warning_seconds` และปิดการส่ง Raw `ciam_client_secret` ใน GET |
| [`backend/app/init_db.py`](file:///d:/Python/IRM/backend/app/init_db.py) | DDL Migrations แยก Transaction พร้อม `SET lock_timeout = '2s';` และ Seed Keys v2.15.0 |
| [`backend/app/main.py`](file:///d:/Python/IRM/backend/app/main.py) | เพิ่ม Middleware `capture_request_ip_context`, `expose_headers` CORS, และ `asyncio.wait_for(seed_data(), timeout=15.0)` |
| [`frontend/src/hooks/useIdleTimeout.ts`](file:///d:/Python/IRM/frontend/src/hooks/useIdleTimeout.ts) | Hook ดักจับ User Activity (Throttle 1.5s) และซิงค์เวลาข้ามแท็บผ่าน `localStorage` |
| [`frontend/src/components/common/IdleTimeoutWarningModal.tsx`](file:///d:/Python/IRM/frontend/src/components/common/IdleTimeoutWarningModal.tsx) | Modal แจ้งเตือนนับถอยหลัง 60 วินาทีก่อนตัดเซสชัน พร้อมปุ่มขยายเวลาใช้งาน |
| [`frontend/src/app/(dashboard)/layout.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/layout.tsx) | เชื่อม `useIdleTimeout` + `IdleTimeoutWarningModal` และ `ForcedPasswordChangeModal` |
| [`frontend/src/app/(dashboard)/admin/logs/page.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/admin/logs/page.tsx) | แสดงผล ค้นหา และ Export CSV คอลัมน์ `Client IP` และ Badge `ciam_sso` / `security_break_glass` / `system_setting` |
| [`frontend/src/app/(dashboard)/admin/settings/page.tsx`](file:///d:/Python/IRM/frontend/src/app/(dashboard)/admin/settings/page.tsx) | เพิ่มช่องตั้งค่า Idle Timeout (นาที) & Warning Countdown (วินาที) และปรับ Masking Display |
| [`frontend/src/app/login/page.tsx`](file:///d:/Python/IRM/frontend/src/app/login/page.tsx) | แสดงแบนเนอร์แจ้งเตือนเมื่อถูก Redirect ด้วย `?reason=idle_timeout` พร้อม 3-Layer Bot Defense |

---

## 🚀 5. คำสั่งอัปเดตและ Rebuild ระบบบน VPS Hostinger (`/var/www/Irm`)

```bash
cd /var/www/Irm
git pull origin main
docker compose up -d --build irm-backend irm-frontend
docker exec -i irm-backend python -m app.migrations.add_ciam_v215_schema
docker compose ps
docker compose logs irm-backend --tail 25
```

---

## 📌 6. Checkpoint สำหรับการเริ่มงานในครั้งหน้า (Next Session)

* **สถานะความพร้อมของโค้ด (Code Readiness):**
  * Latest Code Commit: `d5602ac` (`feat(ciam): implement Enterprise CIAM Integration v2.15.0 compliance`) ถูก Push ขึ้น GitHub `main` แล้ว
  * `python -m py_compile` และ `ast.parse` ผ่านสมบูรณ์ครบ 66 ไฟล์ใน `backend/app` *(หมายเหตุ: เครื่อง Local Windows ไม่มีแพ็กเกจ `fastapi` และ Docker Daemon ไม่ได้เปิดอยู่ จึงยังไม่ได้รัน Runtime Test บน Local)*
  * `npm run build` ใน `frontend` สำเร็จครบ 20/20 Static Pages
* **จุดที่ต้องตรวจสอบต่อเมื่อกลับมาพัฒนา (Post-Deploy Runtime Verification on VPS):**
  1. รันคำสั่งในข้อ 5 บน VPS ตามลำดับ (Rebuild `irm-backend` และ `irm-frontend` ก่อน แล้วค่อยรัน `add_ciam_v215_schema` เพื่อให้ Container มีไฟล์ Migration ล่าสุด)
  2. ตรวจสอบสถานะว่า `irm-backend` และ `irm-frontend` อยู่ในสถานะ `Up` และตรวจสอบ Health Endpoint
  3. ทดสอบ Login ด้วยบัญชีปกติ และตรวจสอบหน้า `Transaction Logs` (`/admin/logs`) ว่าคอลัมน์ `Client IP` แสดงผลครบถ้วนและไม่มีค่าว่าง
  4. ทดสอบการเข้าสู่ระบบผ่าน Central IAM SSO และตรวจสอบ Header `X-CIAM-Framework-Version: 2.15.0` พร้อมการรับ Account จาก CIAM
  5. ทดสอบ Idle Timeout Warning Modal และการปรับค่า `ciam_idle_timeout_minutes` / `ciam_idle_warning_seconds` ในหน้า System Settings (`/admin/settings`)
