# 📌 IRM — Central IAM SSO Integration Checkpoint

> บันทึกสถานะการพัฒนาระบบเชื่อมต่อ Central IAM SSO ตามเอกสาร `docs/SPOKE_ENTERPRISE_INTEGRATION_SPECIFICATION.md`  
> อัปเดตล่าสุด: 23 ธันวาคม 2026 (CIAM Specification v2.20.0 Compliant)

---

## 🎯 ความคืบหน้ารายขั้นตอน (Step-by-Step Progress)

- [x] **Step 1: Database Seed & In-Memory Config Service (Zero .env)**
  - [x] เพิ่ม Seed คีย์ `ciam_*` ใน `backend/app/init_db.py`
  - [x] สร้าง `backend/app/services/ciam_config_service.py` (In-Memory Cache + DB Query + Cache Invalidation)
  - [x] ทดสอบ Seed ลงฐานข้อมูล และทดสอบอ่านค่า สำเร็จ 100%
- [x] **Step 2: Group A Settings APIs (`routers/settings.py`)**
  - [x] `GET /api/settings/ciam-sso` (Mask Secret `sec_****_2026`)
  - [x] `PUT /api/settings/ciam-sso` (Real-Time Update + Invalidate Cache + Audit Log `update_ciam_settings`)
  - [x] `POST /api/settings/ciam-sso/test-connection` (Latency, Discovery URL, JWKS test)
  - [x] ทดสอบเรียก API ทั้ง 3 ตัวจริงผ่าน 100% (ป้องกัน Secret Overwrite, ลง Transaction Log ครบถ้วน)
- [x] **Step 3: Group B SSO Execution APIs Refactoring (`routers/sso.py`)**
  - [x] ปรับให้ดึง Config ผ่าน `ciam_config_service` (Zero `.env`)
  - [x] ตรวจสอบเงื่อนไข `ciam_sso_enabled` และ `ciam_break_glass_active`
  - [x] ปรับ Auto-Provision ให้แมปเข้ากลุ่ม `PU User` อย่างปลอดภัย
  - [x] บันทึก Transaction Logs ตามมาตรฐาน ISO 27001 (รหัส `SSO-01` ถึง `SSO-04`, `BG-01`, `BG-02`)
  - [x] ทดสอบเรียก Endpoint จริง (`/config`, `/authorize-url`, `/break-glass-toggle`) ทำงานถูกต้อง 100%
- [x] **Step 4: Frontend UI ในหน้า System Settings (`/admin/settings`)**
  - [x] เพิ่มการ์ด "Central IAM SSO" สไตล์ Clean Corporate Light Theme ตามกฎ `MEMORY.md`
  - [x] แสดง Status Pill Badge `[ 🟢 Active / Ready ]`, `[ ⚠️ Break-Glass Active ]`, `[ ⏸️ Disabled ]`
  - [x] ปุ่มทดสอบการเชื่อมต่อ `[ ⚡ ทดสอบการเชื่อมต่อ ]` พร้อมแสดง Latency และ Status Alert
  - [x] ฟอร์มแก้ไขคอนฟิก (Base URL, Client ID, Masked Secret, AD Gateway, Auto-Provision Group, TTL)
  - [x] Break-Glass Emergency Control Panel (สวิตช์เปิด/ปิดโหมดฉุกเฉิน พร้อมคำเตือนสีส้มอ่อนและบันทึก Audit Log)
  - [x] อัปเดตหน้า Login (`/login`) ให้ตรวจเช็คสถานะ SSO/Break-Glass พร้อมแสดงป้ายเตือนอัตโนมัติ
- [x] **Step 5: การตรวจสอบความสมบูรณ์และทดสอบระบบโดยรวม (Local Verification)**
  - [x] Python syntax compile check (`py_compile` backend files: 100% PASS)
  - [x] Next.js Type Check & Build (Compile PASS 20/20 Static Pages)
  - [x] ทดสอบ Backward Compatibility: การล็อกอินด้วย Username/Password ปกติยังทำงานได้ 100%
- [x] **Step 6: มาตรฐานความปลอดภัย Enterprise Central IAM v2.12.0 (12/11/2026)**
  - [x] **หมวด G (ข้อกำหนดที่ 13):** Local Password Policy & 90-Day Forced Rotation Framework (คอลัมน์ `password_changed_at`, `must_change_password`, Complexity 6 ข้อ, Endpoint `/api/auth/local/change-password`, และ `ForcedPasswordChangeModal`)
  - [x] **หมวด F (ข้อกำหนดที่ 12):** In-App 3-Layer Bot Defense (Sliding-Window IP Rate Limiter 10 req/60s, Decoy Honeypot `corporate_fax`/`security_honey`, Timing Velocity Guard < 400ms)
  - [x] **หมวด B.3:** RFC 9700 Seamless SSO Initiation Bounce (`/auth/start`) และรองรับ `code_verifier: Optional` ใน `/callback`
- [x] **Step 7: มาตรฐาน Enterprise Central IAM v2.13.0–v2.15.0 (27/11/2026)**
  - [x] **หมวด H (v2.14.0–v2.15.0):** Configurable Per-App Idle Session Timeout (`ciam_idle_timeout_minutes`, `ciam_idle_warning_seconds`), Backend `session_activity_service.py` + `get_current_user` (`X-Session-Expired: idle_timeout`), `/api/auth/heartbeat`, `/api/auth/logout`, Frontend `useIdleTimeout` + `IdleTimeoutWarningModal` + `/login?reason=idle_timeout` + Settings UI
  - [x] **Section 2.2 & 4 (v2.15.0):** Mandatory `transaction_logs.ip_address VARCHAR(50) NOT NULL` + `idx_trans_logs_ip`, `request_context.py` + `'127.0.0.1 (SYSTEM)'` fallback, และแสดงผล/ค้นหา/Export CSV `Client IP` ใน `/admin/logs`
  - [x] **v2.13.0 & Security Hardening:** `framework_version: "2.15.0"` + Header `X-CIAM-Framework-Version`, Local Account `password`/`must_change_password`, Least Privilege fallback, `/api/directory/accounts` fallback route, Admin Guard บน `/break-glass-toggle`, และ Mask Secret ใน GET Settings
- [x] **Step 8: มาตรฐาน Enterprise Central IAM v2.16.0–v2.17.0 (11/12/2026)**
  - [x] **หมวด H (v2.17.0):** Coordinated SSO Idle Logout (`/api/v1/oauth/logout?full_logout=1&reason=idle_timeout`), Mandatory `prompt=login&reason=idle_timeout`, Framework Version `"2.17.0"`, และ Strict OIDC `issuer` verification
  - [x] **หมวด F (v2.16.0):** Clock-Skew-Proof Server-Signed HMAC Challenge (`GET /api/v1/auth/login-challenge`), Monotonic Fallback, `autoComplete` Password Manager Compatibility, Rate Limit บน `/api/auth/sso/callback`, `BG-02` Log, แบนเนอร์ Break-Glass และ Mask Secrets ใน `GET /api/settings`
  - [x] **หมวด I (v2.16.0):** Docs-as-Code 5 ไฟล์ใน `docs/blueprint/*.md` (Zero Secrets + Docker Mount), Admin-Only API `GET /api/v1/system/blueprint` & `/export`, หน้า `/admin/settings/blueprint` (Mermaid + Search + Export `.md` + Print/PDF), และกฎ "No Doc, No Done" ใน `AGENTS.md`
- [x] **Step 9: มาตรฐาน Enterprise Central IAM v2.18.0 — OWASP API Security Top 10 (2023) (14/12/2026)**
  - [x] **หมวด J (API1, API3, API5):** Item-group ownership checks (`operation.py`, `history.py`), Token-only ownership enforcement (`supplier_portal.py`), `require_permission` / `require_any_permission` (`groups.py`, `sap.py`, `operation.py`), `Auditor` Read-Only guard (`dependencies.py`), และ Password Secret Masking ใน `GET /api/settings` (คง 3 API Keys ให้ Admin ดู/Copy ได้)
  - [x] **หมวด J (API2, API4, API6):** `secrets.compare_digest` (`qms_integration.py`, `sap.py`), `POST /api/users/telegram-bind-status` แทน `?token=`, Scoped Rate Limiters (`auth_aux`, `ai_chat`, `notification`, `portal`), Payload Cap `2 MB`/`10 MB` (`413`), และ `logs.py` `page_size <= 100`
  - [x] **หมวด J (API7, API8, API9, API10):** `url_guard.py` + `follow_redirects=False` / `NoRedirectHandler` ทุก Outbound HTTP Call, ปิด `/docs`/`/redoc`/`/openapi.json` บน Production (`APP_ENV=production` + Nginx 404), Security Headers, Global Safe Error 500, API Inventory ใน `docs/blueprint/04-data-and-api.md`, และ `CIAM_FRAMEWORK_VERSION = "2.18.0"`
- [x] **Step 10: มาตรฐาน Enterprise Central IAM v2.19.0–v2.20.0 (23/12/2026)**
  - [x] **v2.19.0:** Entry-Origin-Aware Logout (`local` vs `sso/direct` vs `sso/portal`) & Strict Local Isolation (`1fb5f0d`)
  - [x] **หมวด K ข้อ 17.1:** Strict Admin-Only Settings Visibility & RBAC (`require_strict_admin` + Hard-hide `/admin/settings` + `GET /api/ai/status` สำหรับ `SpokeCopilotWidget`, คงสิทธิ์ `Auditor` บน Blueprint)
  - [x] **หมวด K ข้อ 17.2–17.4:** `transaction_logs.event_id` & `severity` + `event_taxonomy.py` (Windows-aligned Event IDs `4624`–`5603` + Secret Redaction) + `ciam_log_shipper.py` (Non-blocking `POST /api/v1/logs/ingest`) + สวิตช์ `ciam_log_shipping_enabled` & ปุ่มทดสอบ (`POST /api/settings/ciam-sso/test-log-ingest`) ใน Section 6 + เติม Audit Logs ที่ขาด (`users.py`, `settings.py`, `sap.py`, `auth_matrix.py`)
  - [x] **หมวด K ข้อ 17.5:** `GET /api/logs/export?format=csv|json|cef` + Expandable Row Drawer & `Event ID`/`Severity` Filters บน `/admin/logs` + `CIAM_FRAMEWORK_VERSION = "2.20.0"`
- [x] พร้อม Git Commit & Push เพื่อ Deploy ขึ้น VPS Hostinger (`/var/www/Irm`)

---

## 🛑 กฎสำคัญ:
1. ทำทีละ Step และรายงานผลให้ User ทราบ
2. ห้าม `git push` จนกว่าจะตรวจสอบครบทั้ง Step 1 ถึง Step 5 และ User อนุมัติ
3. ระบบ Production ต้องไม่เกิด Downtime และ Business Logic เดิมห้ามผิดเพี้ยน 100%
