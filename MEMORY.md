# 🧠 IRM Project — MEMORY & WORKFLOW RULES

> **บันทึกข้อตกลง กฎเหล็ก และบริบทสำคัญของระบบ IRM (Incoming Raw Material)**  
> **อัปเดตล่าสุด:** 23 ธันวาคม 2026  
> **Repository:** `https://github.com/nchaiwat/IRM` (Branch: `main`)  
> **Production URL:** `https://irm.windowasia.com`  
> **VPS Hostinger Path:** `/var/www/Irm`

---

## 🚨 1. กฎเหล็กในการทำงานกับ User (Strict Protocol — ห้ามลืมเด็ดขาด)

### 1.1 กระบวนการจบงานทุกครั้งหลัง Modify เสร็จ (CRITICAL Mandatory Workflow)
**เมื่อทำงานแก้ไขโค้ด (Modify) เสร็จสิ้นในทุกๆ รอบ ให้ปฏิบัติตามลำดับขั้นตอนนี้เสมอโดยอัตโนมัติ โดยที่ User ไม่จำเป็นต้องทักหรือร้องขอ:**
1. **Compile & ตรวจสอบความถูกต้องบน Local ให้เรียบร้อย 100%:**
   - **Backend:** ตรวจสอบ Syntax และการทำงานของ API
   - **Frontend:** ตรวจสอบ Next.js Type Check & Build ให้ผ่านสมบูรณ์
2. **รายงานสรุปสถานะให้ User ทราบ:**
   - แจ้งให้ชัดเจนว่าระบบ Compile ผ่านเรียบร้อยดี หรือมีจุดใดติดขัดหรือไม่
3. **Auto Git Push:**
   - ทำการ `git add .`, `git commit -m "..."`, และ `git push origin main` ขึ้น GitHub ให้เรียบร้อยก่อนส่งมอบงานทุกครั้ง
4. **ปิดท้ายคำตอบด้วยชุดคำสั่งรันบน VPS เสมอ (ห้ามลืมเด็ดขาด):**
   ```bash
   # 1. ไปที่โฟลเดอร์โปรเจกต์ IRM บน VPS
   cd /var/www/Irm
   # 2. ดึงโค้ดล่าสุดจาก GitHub
   git pull origin main
   # 3. สั่ง Rebuild คอนเทนเนอร์ Backend และ Frontend (รันเฉพาะตัวที่แก้ ไม่กระทบ DB และ Redis เดิม)
   docker compose up -d --build irm-backend irm-frontend
   ```
   *(หากมีการเปลี่ยนแปลงโครงสร้าง Database ให้แนบคำสั่ง `docker exec -i irm-backend python backend/scripts/...` ตามความจำเป็น)*

### 1.2 สไตล์การสื่อสาร (Communication Style)
* **กระชับ ชัดเจน ตรงประเด็น ไม่เยิ่นเย้อ:** สรุปสาระสำคัญเป็นข้อๆ หลีกเลี่ยงคำบรรยายที่เวิ่นเว้อ
* ทุกคำตอบต้องสะท้อนโค้ดจริงในระบบเสมอ

### 1.3 กฎ Route Precedence ของ FastAPI
* ใน FastAPI ต้องประกาศ Route ที่เป็น **Literal Path** (เช่น `/bulk-update`, `/send-all-portal-emails`, `/sync-sap`, `/inbound-deliveries`) **ก่อน (Before)** Route ที่มี **Path Parameter** (เช่น `/{supplier_id}`, `/{item_id}`, `/{user_id}`) เสมอ เพื่อป้องกัน Error 422

### 1.4 กฎการแก้ไขเฉพาะจุดและห้ามกระทบ Logic UX/UI เดิม (Surgical Edits & Preserve Existing Logic/UI)
* **แก้เฉพาะจุดที่ต้องการเท่านั้น (Surgical Modifications Only):** แก้ไขตรงจุดที่ได้รับมอบหมาย ห้ามแก้ลามไปยังโมดูลหรือฟังก์ชันอื่นที่ไม่เกี่ยวข้องโดยเด็ดขาด
* **ห้ามเปลี่ยนแปลง Logic หรือ UX/UI เดิมที่ใช้งานได้ดีอยู่แล้ว:** รักษาพฤติกรรมการทำงานเดิม, โครงสร้างหน้าตา, และ Workflow เดิมที่ทำงานถูกต้องไว้ 100% ห้ามรื้อหรือปรับแต่งส่วนอื่นโดยพลการ
* **ห้ามเพิ่ม Setting Field ซ้ำซ้อนเมื่อมี Entity ในระบบอยู่แล้ว (Zero Redundant Settings):** หากข้อมูลใดมีการจัดเก็บและบริหารจัดการอยู่ใน **User Management** (เช่น รายชื่อผู้ใช้, อีเมล, กลุ่มสิทธิ์) หรือ Master อื่นๆ อยู่แล้ว **ห้ามไปเพิ่มช่อง Input หรือ Setting Field ใน System Settings ซ้ำซ้อนเด็ดขาด** ให้ระบบ Query อ้างอิงจากฐานข้อมูลหลักโดยตรงเท่านั้น
* **ทิศทางและโทนสีของ UI/UX ต้องกลมกลืนและสอดคล้องกัน (Design Tone Consistency):**
  * หน้าการตั้งค่า (System Settings) และหน้าจอทำงานหลัก ต้องเน้นความสะอาด คลีน เรียบหรูในโทนเดียวกัน (Corporate Light Theme)
  * **ไม่มีอะไรให้โดดเด่นเป็นพิเศษเกินความจำเป็น:** ห้ามใช้ Dark Background หรือ Widget สีตัดที่ดึงสายตาและสร้างความซ้ำซ้อน
  * สถานะความพร้อมการทำงาน (Health/Active Status) ให้แสดงเป็น **ไอคอนหรือ Status Pill Badge เล็กๆ เรียบหรู** กำกับข้างหัวข้อในแต่ละการ์ด (เช่น `[ 🟢 Active / Ready ]`)
  * **ไม่ทำข้อมูลหรือสถิติกระจัดกระจาย:** ข้อมูลการเชื่อมต่อหรือ Logs ทุกชนิดต้องรวมศูนย์ไว้ที่ **Transaction Logs (`/admin/logs`)** เท่านั้น ไม่สร้างกล่องสถิติยิบย่อยซ้ำซ้อนในหน้า Settings

### 1.5 กฎมาตรฐานวันที่บริสุทธิ์ (Pure Date Standard) และรูปแบบ dd/mm/yyyy ทั่วทั้งระบบ
* **Pure Date Only:** ข้อมูลวันที่ส่งมอบ (`estimate_date`, `due_date`, `po_date`, `delivery_date`) ในฐานข้อมูลต้องเป็นประเภท `DATE` และใน Python ต้องเป็น `datetime.date` เท่านั้น (ห้ามใช้ `TIMESTAMPTZ` หรือเก็บเวลา 00:00 UTC ที่ทำให้เกิด Date Shift ข้ามวันเด็ดขาด)
* **มาตรฐานการแสดงผล `dd/mm/yyyy` (ค.ศ.):**
  * ทุกหน้าจอ (Operation, Calendar, Receiving Checklist, History, Master, Portal) ต้องแสดงผลวันที่เป็น **`dd/mm/yyyy`** (เช่น `08/09/2026`)
  * ฟังก์ชันแปลงวันที่ต้องจัดการสตริง `YYYY-MM-DD` เป็น `dd/mm/yyyy` โดยตรง ไม่ผ่าน `new Date(str)` ที่เสี่ยงต่อการโดน UTC ดึงวันถอยหลัง
  * ช่องรับค่า (Input) ต้องรับในรูปแบบ `dd/mm/yyyy` และแปลงเป็น `YYYY-MM-DD` ก่อนส่งบันทึกเข้า API
  * การเปรียบเทียบ Overdue / Near Due ให้เปรียบเทียบกับวันที่ปัจจุบันของ `Asia/Bangkok` เที่ยงคืนตรงวันเสมอ

### 1.6 มาตรฐานการเปรียบเทียบเวลาสตริงใน APScheduler (Time Normalization Standard)
* การตรวจสอบเวลาใน Minute-Checker ทุกตัว (เช่น `job_daily_pu_remind_email`, `job_daily_morning_telegram_summary`, `job_daily_inbound_telegram_dm`) ต้องแปลงเวลาเป้าหมายผ่านฟังก์ชัน `_normalize_hm(t_str)` เสมอ เพื่อรับประกันว่าไม่ว่าเวลาจะถูกป้อนเป็น `"7:50"` หรือ `"07:50"` จะถูก Normalize ให้อยู่ในรูป `"07:50"` สองหลักตรงกับ `now_bkk.strftime("%H:%M")` 100% ป้องกันกรณีเวลาไม่ตรงกันแล้ว Job ไม่ทำงาน

---

## 📌 2. ลำดับเมนูที่เป็นทางการของระบบ (Official Menu Order)

เมนูในระบบถูกกำหนดลำดับและจัดเรียงไว้ดังนี้:
1. **Dashboard** (`/dashboard`)
2. **Operation** (`/operation`)
3. **Calendar** (`/calendar`)
4. **Receiving Checklist** (`/receiving-checklist`) *(ต่อจาก Calendar)*
5. **Item Master** (`/items`)
6. **Supplier Master** (`/suppliers`)
7. **History** (`/history`)
8. **System Blueprint** (`/system-blueprint`) *(ต่อจาก History)*
9. **Admin** (System Setting, User Management, Group Management, Auth Matrix, Logs)

---

## 🔑 3. สรุป Business Logic และกลไกหลักของระบบ

### 3.1 การซิงค์ SAP B1 (One-Way Inbound)
* ซิงค์ข้อมูล PO สถานะ Open (O) จาก SAP MS SQL Server (`Report 8`) ทุกวันเวลา 06:45 น. (ไม่มี 04:00 น. ในระบบแล้ว)
* **ไม่มีการเขียนข้อมูลกลับไปแก้ไขที่ SAP เด็ดขาด (Zero Write-Back)**
* รายการที่รับครบใน SAP (`LineStatus = 'C'`) จะถูกย้ายเข้าหน้า History อัตโนมัติ

### 3.2 กฎความปลอดภัยและการสะสม Master (Append-Only Masters)
* **Item Master และ Supplier Master:** ข้อมูลมีแต่เพิ่มขึ้นเรื่อยๆ **ไม่มีการลบออกหรือลดลงเด็ดขาด**
* **คำจำกัดความของ "สินค้าใหม่" (Item `is_new` Logic):**
  * ข้อมูลดึงมาจาก SAP มีทั้งเพิ่มขึ้นและลดลงจากเมื่อวาน
  * **เฉพาะ Item ที่เพิ่งปรากฏเพิ่มขึ้นใหม่จากรอบเมื่อวานเท่านั้นที่จะถือว่าเป็นสินค้าใหม่ (`is_new = True`)**
  * เมื่อข้ามวัน หรือมีอยู่ใน Master เดิมอยู่แล้ว จะถือว่า **"ไม่ใหม่" (`is_new = False`)** ทันที
  * เมื่อข้อมูลจาก SAP ตรงกับรายการเดิมใน Item Master:
    * **ห้ามแตะต้องและห้ามแก้ไขทับ** ทั้ง `lead_time_days` และ `notify_alert_days` (คงค่าเดิมที่จัดซื้อตั้งไว้ 100%)
* **Supplier Master:** คงค่าการติดต่อและสิทธิ์ `allow_over_delivery` เดิมไว้เสมอ

### 3.3 กลไก Supplier Portal Token & Reuse Logic
* **รอบเวลาหมดอายุตาม PRD:**
  * รอบวันจันทร์ 08:00 น. ➔ หมดอายุ **คืนวันพุธ เวลา 23:59:59 น.**
  * รอบวันพฤหัสบดี 08:00 น. ➔ หมดอายุ **คืนวันอาทิตย์ เวลา 23:59:59 น.**
* **Reuse Active Token:** การส่งอีเมลซ้ำ หรือการ Copy Link ในรอบเดียวกัน จะ **ใช้ Token และ URL เดิม** ไม่ตัดสิทธิ์หรือทำให้ลิงก์เดิมในอีเมลเสีย
* **Single-PO Token:** ลิงก์ด่วนราย PO สำหรับส่งทาง Line มีอายุ 1 ชั่วโมง (และ Reuse เช่นกัน)
* **One-Time Submit Lock:** เมื่อ Supplier กด Submit แล้ว ลิงก์จะถูกล็อค (Expired) ทันที

### 3.4 ฟังก์ชันหน้า Calendar: โหมดรายปี & Universal Search
* **โหมดรายเดือน vs รายปี:** สลับดูตารางเดือน หรือการ์ดสรุป 12 เดือนของทั้งปี
* **Universal Search:** ช่องค้นหาคำค้นด่วนแบบ Real-time ค้นหาได้ทุกคำ (PO, รหัสสินค้า, ชื่อสินค้า, ชื่อคู่ค้า) ข้ามปี พร้อมปุ่ม "ไปที่วัน" เปิดดูรายละเอียดทันที

### 3.5 หน้า Receiving Checklist (ใบตรวจรับสินค้าจริง)
* สรุปรายการสินค้าที่มีนัดส่งมอบในวันที่เลือกสำหรับคลังสินค้า, รปภ., และ QC
* มีช่องกรอกผลตรวจรับ, ทะเบียนรถ, จำนวนรับจริง พร้อมปุ่มสั่งพิมพ์ A4 แนวนอน (Print-Ready)

### 3.6 หน้า System Blueprint (พิมพ์เขียวระบบ)
* หน้ารวมสถาปัตยกรรมระบบ 5 ขั้นตอน, กฎเงื่อนไข (Conditions), ตารางสิทธิ์ User Roles, กลไกความปลอดภัย Token, ไทม์ไลน์เวลาอัตโนมัติ
* มีปุ่มคัดลอก **AI Prompts ภาษาไทย** สำหรับนำไปสร้าง Presentation และ Infographic

### 3.7 Central Identity Management API (SCIM-Like Integration)
* ให้บริการ Endpoint มาตรฐานสำหรับเชื่อมต่อกับระบบ Central IAM ของบริษัท:
  * `GET /api/v1/directory/accounts` — ดึงบัญชีทั้งหมดไปตรวจสอบ (Reconciliation)
  * `PATCH /api/v1/directory/accounts/{username}/status` — ระงับสิทธิ์พนักงานลาออกทันที (Instant Offboarding)
  * `POST /api/v1/directory/accounts` — สร้างบัญชีผู้ใช้งานใหม่แบบ Real-time (Instant Provisioning)
* ควบคุมความปลอดภัยด้วย `X-Management-API-Key` และ IP Whitelisting
* จัดทำเอกสารข้อกำหนดระดับองค์กร: [`docs/CENTRAL_IDENTITY_MANAGEMENT_API_SPEC.md`](file:///d:/Python/IRM/docs/CENTRAL_IDENTITY_MANAGEMENT_API_SPEC.md) และพิมพ์เขียวแอปพลิเคชันส่วนกลาง: `D:\Python\Central-IAM\PRD.md`

### 3.8 การเชื่อมต่อ QMS Inbound Deliveries Integration API
* QMS เป็นฝ่ายดึงข้อมูลเข้าหาตัวเอง (Pull Model): `GET /api/external/qms/inbound-deliveries`
* IRM ไม่เป็นผู้ยิงส่งข้อมูลออกไป ไม่มีปุ่มทดสอบส่ง JSON
* ทุกคำขอจาก QMS ถูกบันทึกลงใน **Transaction Logs** โดยตรง และแจ้งเตือนผ่าน Telegram แบบ Real-time

### 3.10 การแจ้งเตือนยอดวัตถุดิบขาเข้าประจำวันรายบุคคล (Daily Inbound Telegram DM for Non-PU Staff)
* **วัตถุประสงค์:** แจ้งข้อมูลสินค้าเข้าทุกเช้าให้กับแต่ละหน่วยงานที่ไม่ใช่ PU (PC, สโตร์/คลัง, QC) ล่วงหน้าเฉพาะกลุ่มสินค้าที่ตนเองรับผิดชอบ
* **ส่งตรงรายบุคคล (DM):** ส่งข้อความเข้า Telegram Chat ID ของพนักงานแต่ละคนตามที่ระบุใน User Management
* **คัดกรองตามกลุ่มสินค้า (Item Groups):** สรุป 3 ส่วน: 1) ของเข้าวันนี้, 2) ประมาณการ 3 วันข้างหน้า, 3) รายการค้างส่งเกินกำหนด (Overdue)
* **Master Safeguard Switch:** สวิตช์หลักใน System Settings สำหรับ Admin เปิด/ปิดระบบ DM ภาพรวม พร้อมช่องกำหนดเวลาส่ง (07:30 น.) และแถบจำลองการส่งทดสอบ (Test Simulation)
### 3.11 การเพิ่มประสิทธิภาพฐานข้อมูล (Database Performance) และ PO-Level Portal Token
* **PostgreSQL Indexes:** ตาราง `po_items`, `sub_items`, `po_headers`, `po_item_audit_logs`, `users` มี Index บน Foreign Key และเงื่อนไข Filter หลักทั้งหมด ป้องกัน Sequential Scan
* **Eliminate Cascade Queries:** ยกเลิก `lazy="selectin"` บน `Group.users` และ `Menu.auth_entries` เปลี่ยนเป็น `lazy="select"` เพื่อหยุดการโหลด User และ Menu ซ้ำซ้อนหลายสิบ Query ต่อ Request
* **PO-Level Portal Link & Lock:** ปุ่ม `[ 🔗 ]` บนหน้า Operation สร้าง Token ระดับ PO และล็อค **ทุกรายการใน PO นั้น** เป็น `awaiting_supplier` และ `locked_by = 'supplier'`
* **Token Expiry Standard:** ใช้วันหมดอายุรอบ PRD (พุธ 23:59 น. / อาทิตย์ 23:59 น.) พร้อม Cushion ขั้นต่ำ 12 ชม. และฟอร์แมตเวลาแสดงผลเป็น `Asia/Bangkok` (+07:00)

### 3.12 ระบบส่งอีเมลสรุปงานและของส่งวันนี้ให้จัดซื้อ (Daily PU Reminder Email with 2-Sheet Excel)
* **วัตถุประสงค์:** ส่งอีเมลสรุปภาพรวม PO/Item ที่ยังไม่ Confirm กำหนดส่ง และรายการที่มีกำหนดส่งของวันนี้ พร้อมแนบไฟล์ Excel 2 Sheet ให้ทีมจัดซื้อทุกเช้า
* **การดึงผู้รับรายงาน:** ดึงอีเมลจริงของผู้ใช้ทุกคนที่ `is_active == True` และสังกัดกลุ่ม `PU User` จากฐานข้อมูล **User Management** โดยตรง ไม่สร้างฟิลด์กรอกอีเมลซ้ำซ้อนในหน้า Settings
* **โครงสร้าง Excel 2 Sheet:**
  * **Sheet 1 (รอ Confirm วันส่งมอบ):** หัวตารางสีน้ำเงินเข้ม สรุป PO และ Item ที่ยังไม่ได้รับการ Confirm วันส่งมอบ
  * **Sheet 2 (กำหนดส่งมอบวันนี้):** หัวตารางสีเขียวมรกต แสดงรายการที่มี `estimate_date` ตรงกับวันที่ปัจจุบันของ `Asia/Bangkok`
* **ระบบ Scheduler & Safeguard:**
  * มีสวิตช์เปิด/ปิด (`pu_remind_mail_enabled`) และช่องระบุเวลาส่ง (`pu_remind_mail_time`) ใน System Settings (Section 2)
  * ใช้ APScheduler Minute-Checker ร่วมกับฟังก์ชัน `_normalize_hm` จัดรูปแบบเวลามาตรฐาน
  * มีตัวแปร Debounce `_last_pu_remind_date` รับประกันการยิงส่งเพียง 1 ครั้งต่อวัน

### 3.13 มาตรฐานตรวจสอบ CIAM Origin IP (`157.173.219.153`) ใน `central_management.py` และ `sso.py`
* `verify_central_management_access` อ่าน `x-ciam-origin-ip` -> `x-origin-ip` -> `x-forwarded-for` (`.split(",")[0].strip()`) และบังคับรวม `"157.173.219.153"` ไว้ใน `allowed_ips` เสมอ (พร้อมใช้ `network_ip` เมื่อ `X-Management-API-Key` ไม่ถูกต้อง)
* `handle_sso_callback` บันทึก `ciam_origin_ip` (`157.173.219.153`) ลง `details["ip"]` และ `ip_address` สำหรับเหตุการณ์หลังยืนยัน JWKS (`login_success`, `auto_provision_user`, `account_deactivated`) และเก็บ IP เบราว์เซอร์ไว้ใน `details["browser_ip"]` ส่วน `toggle_break_glass_mode` อ่านผ่าน `_extract_request_ip(..., prefer_ciam_origin=True)` และต้องผ่านสิทธิ์ Admin (`/admin/settings`, `edit`)

### 3.14 มาตรฐาน Central IAM Enterprise Integration v2.15.0–v2.20.0 (23 ธันวาคม 2026)
* **Strict Admin-Only Settings, Windows Event IDs & Spoke Log Ingestion (หมวด K — v2.20.0):**
  * ล็อค `/api/settings/*`, webhook/agent/token controls, และ `/break-glass-toggle` ด้วย `require_strict_admin` (เฉพาะ `SUPER_ADMIN` / `ADMIN` — ตอบ `403` สำหรับ `AUDITOR`, `IT_HELPDESK`, และ User ทั่วไป) ส่วน `Auditor` ยังเข้าดู `/admin/settings/blueprint` และ `/api/v1/system/blueprint*` ได้ตามหมวด I
  * แยก `GET /api/ai/status` (`{"enabled": bool}`) ให้ `SpokeCopilotWidget` ใช้งานโดยไม่เปิด `/api/settings/ai`
  * เพิ่มคอลัมน์ `transaction_logs.event_id` & `severity`, สร้าง `event_taxonomy.py` (Windows Security Event IDs `4624`–`5603` + Secret Redaction), และ `ciam_log_shipper.py` ส่งเหตุการณ์ความปลอดภัยแบบ Fire-and-Forget ไปยัง `POST {ciam_base_url}/api/v1/logs/ingest` พร้อมสวิตช์ `ciam_log_shipping_enabled` และปุ่มทดสอบ `POST /api/settings/ciam-sso/test-log-ingest` ในหน้า `/admin/settings` (Section 6) โดยใช้ `ciam_base_url` และ `management_api_key` เดิม
  * อัปเกรด `logs.py` (`event_id`/`severity` filters + `GET /api/logs/export?format=csv|json|cef` ก่อน `/{log_id}`), หน้า `/admin/logs` (Expandable Row Drawer + Export `CSV`/`ECS JSON`/`CEF`), และ `"framework_version": "2.20.0"`
* **Entry-Origin-Aware Logout & Strict Local Isolation (v2.19.0):** แยก `local` (กลับ Spoke `/login` เท่านั้น), `sso/direct` (`full_logout=1` กลับ Spoke `/login`), และ `sso/portal` (`return_to_portal=1` กลับ `/portal` เฉพาะเมื่อยังมี CIAM Session)
* **OWASP API Security Top 10 (2023) & ThaiCERT Compliance (หมวด J — v2.18.0):**
  * **BOLA/BFLA/BOPLA:** Item-Group Ownership Check ใน `operation.py`/`history.py`, Cryptographic Token Ownership ใน `supplier_portal.py`, `require_permission` บน `groups.py`/`sap.py`/`operation.py`, `Auditor` Read-Only Guard, และ Mask Password Secrets ใน `GET /api/settings` (คง `management_api_key`, `qms_api_key`, `sap_ingest_token` ให้ Admin กดดู/Copy ได้ตามนโยบาย)
  * **Token Hygiene & Scoped Rate Limits:** `secrets.compare_digest` บน M2M/QMS/SAP Keys, `POST /api/users/telegram-bind-status` แทน `?token=`, Scoped Rate Limiters (`ai_chat`, `notification`, `auth_aux`, `portal`), Payload Cap `2 MB`/`10 MB` (`HTTP 413`), และ `logs.py` `page_size <= 100`
  * **SSRF & Production Hardening:** `url_guard.validate_outbound_url` (บล็อก Metadata/Link-Local, อนุญาต Intranet AD Gateway/Ollama/SAP API) + `follow_redirects=False` ทุก Outbound Call, ปิด `/docs`/`/redoc`/`/openapi.json` บน Production (`APP_ENV=production` + Nginx 404), Security Headers, Global Safe 500 Handler, API Inventory ใน `04-data-and-api.md`, และ `"framework_version": "2.18.0"`
* **Configurable Idle Session Timeout & Coordinated SSO Logout (หมวด H — v2.15.0 / v2.17.0):** Dual-Timer Session (`ciam_session_ttl_minutes` Hard Limit + `ciam_idle_timeout_minutes` Sliding Inactivity Limit พร้อม `ciam_idle_warning_seconds` นับถอยหลัง) ตรวจสอบทั้งฝั่ง Backend (`session_activity_service.py` + `get_current_user` ส่ง Header `X-Session-Expired: idle_timeout` และบันทึก Log `TO-01`) และฝั่ง Frontend (`useIdleTimeout` + `IdleTimeoutWarningModal` + `triggerCoordinatedIdleLogout` ส่งผ่าน `/api/v1/oauth/logout?full_logout=1&reason=idle_timeout` และแนบ `prompt=login&reason=idle_timeout` ตอน Re-auth)
* **Clock-Skew-Proof Bot Defense (หมวด F — v2.16.0):** Endpoint `GET /api/v1/auth/login-challenge` ออก Server-Signed HMAC Challenge (`delta_ms >= 350ms`) แทน Client Timestamp, `client_elapsed_ms` Monotonic Fallback, `autoComplete="username"`/`"current-password"`, Rate Limit บน `/api/auth/sso/callback`, และ `BG-02` (`fallback_ad_login`)
* **In-App System Blueprint Docs-as-Code (หมวด I — v2.16.0):** เอกสาร 5 ไฟล์ใน `docs/blueprint/*.md` (Zero Secrets) + Admin/Auditor API `GET /api/v1/system/blueprint` & `/export` + หน้า `/admin/settings/blueprint` (Mermaid Renderer, Search, Export `.md`, Print/PDF) + กฎ "No Doc, No Done" ใน `AGENTS.md`
* **Mandatory Audit Trail `ip_address`:** ตาราง `transaction_logs` บังคับคอลัมน์ `ip_address VARCHAR(50) NOT NULL` + `idx_trans_logs_ip` โดย HTTP Request สกัด IP ตัวแรกผ่าน `request_context.py` และ Background Job/Cron ใช้ `'127.0.0.1 (SYSTEM)'` เสมอ
* **Framework Handshake & Group C Hardening:** ส่ง `"framework_version": "2.17.0"` และ Header `X-CIAM-Framework-Version: 2.17.0`, รองรับ `/api/v1/directory/...` และ `/api/directory/...`, รองรับ `password`/`must_change_password` สำหรับ Local Account, บังคับ Least Privilege Fallback (`PU User`/`Viewer` ห้าม Admin), และปิดการส่ง Raw Secret ใน `GET /api/settings`, `GET /api/settings/ciam-sso` และ `GET /api/settings/ai`

---

## 🛠️ 4. คำสั่งสำคัญในการดูแลระบบ

### บนเครื่อง Local (Windows):
```powershell
# รันระบบ Local ผ่าน Docker
docker-compose up -d --build

# ตรวจสอบการ Build Frontend
cd frontend; npm run build

# ตรวจสอบ Python Syntax Backend
python -m py_compile backend/app/services/*.py backend/app/routers/*.py
```

### บน VPS Hostinger (`/var/www/Irm`):
```bash
cd /var/www/Irm
git pull origin main

# รัน Migration สร้าง Performance Index ใน PostgreSQL
docker cp backend/app/migrations/add_performance_indexes.py irm-backend:/app/app/migrations/add_performance_indexes.py
docker exec irm-backend python /app/app/migrations/add_performance_indexes.py

# Rebuild คอนเทนเนอร์ Backend และ Frontend
docker compose up -d --build irm-backend irm-frontend
```
