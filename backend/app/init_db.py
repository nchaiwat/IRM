"""
Database Initialization & Seeding Script — Section-Isolated Commits for Bulletproof Data Seeding.
Each section has its own try/except so a failure in one step never blocks the rest.
"""

import asyncio
from datetime import datetime, timezone, timedelta
from sqlalchemy import select, text
from app.database import Base, engine, AsyncSessionLocal
from app.models import Group, User, Menu, AuthMatrix, SystemSetting, POHeader, POItem, ItemMaster, SupplierMaster, SupplierPortalToken, TelegramBindToken
from app.utils.security import hash_password


async def run_ddl_migrations():
    """
    Run all DDL ALTER TABLE migrations safely with IF NOT EXISTS.
    Each migration is executed in its own isolated transaction so that
    a failure or notice on one does not abort or roll back other migrations.
    """
    migrations = [
        # telegram_bind_tokens table
        """CREATE TABLE IF NOT EXISTS telegram_bind_tokens (
            id SERIAL PRIMARY KEY,
            token VARCHAR(64) UNIQUE NOT NULL,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            is_used BOOLEAN DEFAULT FALSE,
            telegram_chat_id VARCHAR(50),
            expires_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ DEFAULT NOW()
        );""",
        "CREATE INDEX IF NOT EXISTS ix_telegram_bind_tokens_token ON telegram_bind_tokens(token);",

        # users table
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_chat_id VARCHAR(50);",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_inbound_notify BOOLEAN DEFAULT TRUE;",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS allowed_item_groups VARCHAR(200) DEFAULT '*';",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(100);",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS use_ad_auth BOOLEAN DEFAULT FALSE;",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ DEFAULT NOW();",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN DEFAULT FALSE;",
        "UPDATE users SET password_changed_at = COALESCE(created_at, NOW()) WHERE password_changed_at IS NULL;",

        # groups table
        "ALTER TABLE groups ADD COLUMN IF NOT EXISTS allowed_item_groups VARCHAR(200) DEFAULT '*';",
        "ALTER TABLE groups ADD COLUMN IF NOT EXISTS default_page VARCHAR(100) DEFAULT '/dashboard';",

        # po_items table
        "ALTER TABLE po_items ADD COLUMN IF NOT EXISTS line_num INTEGER DEFAULT 0;",
        "ALTER TABLE po_items ADD COLUMN IF NOT EXISTS due_date TIMESTAMPTZ;",
        "ALTER TABLE po_items ADD COLUMN IF NOT EXISTS item_group VARCHAR(50);",
        "ALTER TABLE po_items ADD COLUMN IF NOT EXISTS locked_by VARCHAR(20);",
        "ALTER TABLE po_items ADD COLUMN IF NOT EXISTS lock_expires_at TIMESTAMPTZ;",
        "ALTER TABLE po_items ADD COLUMN IF NOT EXISTS is_new BOOLEAN DEFAULT TRUE;",
        "ALTER TABLE po_items ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();",
        "ALTER TABLE po_items ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;",
        "ALTER TABLE po_headers ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();",

        # item_masters table
        "ALTER TABLE item_masters ADD COLUMN IF NOT EXISTS item_group VARCHAR(50);",
        "ALTER TABLE item_masters ADD COLUMN IF NOT EXISTS is_new BOOLEAN DEFAULT TRUE;",
        "ALTER TABLE item_masters ALTER COLUMN notify_alert_days SET DEFAULT 3;",

        # supplier_masters table
        "ALTER TABLE supplier_masters ADD COLUMN IF NOT EXISTS is_new BOOLEAN DEFAULT TRUE;",
        "ALTER TABLE supplier_masters ADD COLUMN IF NOT EXISTS telephone VARCHAR(50);",
        "ALTER TABLE supplier_masters ADD COLUMN IF NOT EXISTS contact_person VARCHAR(100);",
        "ALTER TABLE supplier_masters ADD COLUMN IF NOT EXISTS last_sent_at TIMESTAMPTZ;",

        # sub_items table — ensure nullable fields are correct
        "ALTER TABLE sub_items ALTER COLUMN updated_by_name DROP NOT NULL;",
        "ALTER TABLE sub_items ALTER COLUMN updated_by_type DROP NOT NULL;",

        # Update username format to Firstname.L
        "UPDATE users SET username = 'Patcha.S' WHERE lower(username) = 'patcha';",
        "UPDATE users SET username = 'Pinyada.S' WHERE lower(username) = 'pinyada';",

        # Migrate Business Dates (estimate_date, due_date, po_date) to pure DATE type safely with Asia/Bangkok conversion
        """DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_name = 'po_items' AND column_name = 'estimate_date' AND data_type LIKE '%timestamp%'
            ) THEN
                ALTER TABLE po_items ALTER COLUMN estimate_date TYPE DATE USING (estimate_date AT TIME ZONE 'Asia/Bangkok')::date;
            END IF;
            IF EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_name = 'po_items' AND column_name = 'due_date' AND data_type LIKE '%timestamp%'
            ) THEN
                ALTER TABLE po_items ALTER COLUMN due_date TYPE DATE USING (due_date AT TIME ZONE 'Asia/Bangkok')::date;
            END IF;
            IF EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_name = 'sub_items' AND column_name = 'estimate_date' AND data_type LIKE '%timestamp%'
            ) THEN
                ALTER TABLE sub_items ALTER COLUMN estimate_date TYPE DATE USING (estimate_date AT TIME ZONE 'Asia/Bangkok')::date;
            END IF;
            IF EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_name = 'po_headers' AND column_name = 'po_date' AND data_type LIKE '%timestamp%'
            ) THEN
                ALTER TABLE po_headers ALTER COLUMN po_date TYPE DATE USING (po_date AT TIME ZONE 'Asia/Bangkok')::date;
            END IF;
        END $$;""",
        "DELETE FROM system_settings WHERE key = 'pu_remind_recipient_emails';",

        # transaction_logs.ip_address (Enterprise CIAM v2.15.0 Mandatory Client IP Logging)
        "ALTER TABLE transaction_logs ADD COLUMN IF NOT EXISTS ip_address VARCHAR(50) DEFAULT '127.0.0.1 (SYSTEM)';",
        "UPDATE transaction_logs SET ip_address = '127.0.0.1 (SYSTEM)' WHERE ip_address IS NULL OR TRIM(ip_address) = '';",
        "ALTER TABLE transaction_logs ALTER COLUMN ip_address SET DEFAULT '127.0.0.1 (SYSTEM)';",
        "ALTER TABLE transaction_logs ALTER COLUMN ip_address SET NOT NULL;",
        "CREATE INDEX IF NOT EXISTS idx_trans_logs_ip ON transaction_logs(ip_address);",

        # transaction_logs.event_id & severity (Enterprise CIAM v2.20.0 Windows-Aligned Event Taxonomy)
        "ALTER TABLE transaction_logs ADD COLUMN IF NOT EXISTS event_id INTEGER;",
        "ALTER TABLE transaction_logs ADD COLUMN IF NOT EXISTS severity VARCHAR(20) DEFAULT 'INFO';",
        "UPDATE transaction_logs SET severity = 'INFO' WHERE severity IS NULL OR TRIM(severity) = '';",
        "ALTER TABLE transaction_logs ALTER COLUMN severity SET DEFAULT 'INFO';",
        "ALTER TABLE transaction_logs ALTER COLUMN severity SET NOT NULL;",
        "CREATE INDEX IF NOT EXISTS idx_trans_logs_event_id ON transaction_logs(event_id);",
        "CREATE INDEX IF NOT EXISTS idx_trans_logs_severity ON transaction_logs(severity);",
    ]

    for sql in migrations:
        try:
            async with engine.begin() as conn:
                await conn.execute(text("SET lock_timeout = '2s';"))
                await conn.execute(text(sql))
        except Exception as e:
            print(f"  ⚠️ DDL notice (non-fatal): {sql[:60]}... → {e}")


async def seed_data():
    # ─── Phase 0: Create Tables + Run DDL Migrations ─────────────────────────
    max_retries = 15
    for attempt in range(1, max_retries + 1):
        try:
            async with engine.begin() as conn:
                # Create all tables that don't yet exist
                await conn.run_sync(Base.metadata.create_all)
            print("✅ Phase 0a: Tables created/verified.")

            # Run column-level migrations with per-statement transaction isolation
            await run_ddl_migrations()
            print("✅ Phase 0b: DDL Migrations applied.")
            break
        except Exception as err:
            if attempt == max_retries:
                print(f"❌ Failed to connect to database after {max_retries} attempts: {err}")
                raise err
            print(f"⏳ Waiting for database connection (Attempt {attempt}/{max_retries})...")
            await asyncio.sleep(2)

    # ─── Step 1: Seed Groups & Users ─────────────────────────────────────────
    try:
        async with AsyncSessionLocal() as session:
            groups_data = [
                ("Admin", "Full system administrator access"),
                ("PU User", "Purchasing department user access"),
                ("Viewer", "Read-only access to calendar and operation"),
            ]
            group_map: dict[str, Group] = {}
            for name, desc in groups_data:
                stmt = select(Group).where(Group.name == name)
                group = (await session.execute(stmt)).scalar_one_or_none()
                if not group:
                    group = Group(name=name, description=desc)
                    session.add(group)
                    await session.flush()
                group_map[name] = group

            admin_hash = hash_password("irm@2026")
            users_to_seed = [
                ("admin", "System Administrator", "admin@company.com", "Admin"),
                ("Patcha.S", "พัชชา สุขสวัสดิ์", "patcha@company.com", "PU User"),
                ("Pinyada.S", "ภิญญาดา สุขสวัสดิ์", "pinyada@company.com", "PU User"),
            ]

            for uname, fname, email, gname in users_to_seed:
                stmt = select(User).where(User.username == uname)
                user = (await session.execute(stmt)).scalar_one_or_none()
                if not user:
                    session.add(User(
                        username=uname,
                        password_hash=admin_hash,
                        full_name=fname,
                        email=email,
                        group_id=group_map[gname].id,
                        is_active=True,
                    ))
                else:
                    user.password_hash = admin_hash
                    user.is_active = True
                    user.group_id = group_map[gname].id
            await session.commit()
            print("✅ Step 1: Groups and Users seeded.")
    except Exception as e:
        print(f"⚠️ Step 1 Error: {e}")

    # ─── Step 2: Seed Menus & Auth Matrix ────────────────────────────────────
    try:
        async with AsyncSessionLocal() as session:
            top_menus_data = [
                ("Dashboard", "/dashboard", "LayoutDashboard", 1),
                ("Operation", "/operation", "ClipboardList", 2),
                ("Calendar", "/calendar", "Calendar", 3),
                ("Receiving Checklist", "/receiving-checklist", "FileCheck", 4),
                ("Item Master", "/items", "Package", 5),
                ("Supplier Master", "/suppliers", "Factory", 6),
                ("History", "/history", "ScrollText", 7),
                ("System Blueprint", "/system-blueprint", "Compass", 8),
                ("Admin", None, "Shield", 9),
            ]

            menu_map: dict[str, Menu] = {}
            for name, path, icon, sort_order in top_menus_data:
                stmt = select(Menu).where(Menu.name == name, Menu.parent_id == None)
                menu = (await session.execute(stmt)).scalar_one_or_none()
                if not menu:
                    menu = Menu(name=name, path=path, icon=icon, sort_order=sort_order, parent_id=None)
                    session.add(menu)
                    await session.flush()
                else:
                    menu.sort_order = sort_order
                    menu.path = path
                    menu.icon = icon
                menu_map[name] = menu

            admin_menu_id = menu_map["Admin"].id
            sub_menus_data = [
                ("System Setting", "/admin/settings", "Settings", 1),
                ("User Management", "/admin/users", "Users", 2),
                ("Group Management", "/admin/groups", "Shield", 3),
                ("Auth Matrix", "/admin/auth-matrix", "Lock", 4),
                ("Transaction Logs", "/admin/logs", "Activity", 5),
            ]

            for name, path, icon, sort_order in sub_menus_data:
                stmt = select(Menu).where(Menu.path == path)
                sub_menu = (await session.execute(stmt)).scalar_one_or_none()
                if not sub_menu:
                    sub_menu = Menu(name=name, path=path, icon=icon, sort_order=sort_order, parent_id=admin_menu_id)
                    session.add(sub_menu)
                    await session.flush()
                else:
                    sub_menu.name = name
                    sub_menu.sort_order = sort_order
                    sub_menu.parent_id = admin_menu_id
                menu_map[name] = sub_menu

            all_menus = (await session.execute(select(Menu))).scalars().all()
            admin_group = (await session.execute(select(Group).where(Group.name == "Admin"))).scalar_one()
            pu_group = (await session.execute(select(Group).where(Group.name == "PU User"))).scalar_one()

            for m in all_menus:
                stmt = select(AuthMatrix).where(AuthMatrix.group_id == admin_group.id, AuthMatrix.menu_id == m.id)
                if not (await session.execute(stmt)).scalar_one_or_none():
                    session.add(AuthMatrix(group_id=admin_group.id, menu_id=m.id, can_view=True, can_create=True, can_edit=True, can_delete=True))

                stmt = select(AuthMatrix).where(AuthMatrix.group_id == pu_group.id, AuthMatrix.menu_id == m.id)
                if not (await session.execute(stmt)).scalar_one_or_none():
                    is_admin_submenu = m.parent_id == admin_menu_id or m.id == admin_menu_id
                    session.add(AuthMatrix(
                        group_id=pu_group.id,
                        menu_id=m.id,
                        can_view=not is_admin_submenu,
                        can_create=not is_admin_submenu,
                        can_edit=not is_admin_submenu,
                        can_delete=False,
                    ))
            await session.commit()
            print("✅ Step 2: Menus & Auth Matrix seeded.")
    except Exception as e:
        print(f"⚠️ Step 2 Error: {e}")

    # ─── Step 3: Seed System Settings ────────────────────────────────────────
    try:
        async with AsyncSessionLocal() as session:
            settings_seed = [
                ("smtp_host", "smtp.gmail.com", "SMTP Mail Server Host", "smtp", "string"),
                ("smtp_port", "587", "SMTP Server Port", "smtp", "integer"),
                ("smtp_user", "itwindowasia@gmail.com", "SMTP Username", "smtp", "string"),
                ("smtp_password", "", "SMTP Password / App Password", "smtp", "string"),
                ("smtp_use_tls", "true", "Use TLS for SMTP", "smtp", "boolean"),
                ("smtp_from_name", "IRM System (No-Reply)", "Sender Name for Emails", "smtp", "string"),
                ("email_batch_size", "20", "Max emails sent per batch chunk", "smtp", "integer"),
                ("email_batch_delay_seconds", "5", "Delay in seconds between batch chunks", "smtp", "integer"),
                ("email_max_per_session", "100", "Max suppliers to send email per session", "smtp", "integer"),
                ("mail_send_days", '["monday", "thursday"]', "Days to send supplier notification emails", "schedule", "json"),
                ("mail_send_time", "08:00", "Daily automated email batch dispatch time", "email", "string"),
                ("mail_schedule_enabled", "false", "Enable automated scheduled email dispatch to suppliers (Safety locked during implementation)", "email", "boolean"),
                ("sap_sync_time", "06:45", "Time of day to sync open POs from SAP (HH:MM)", "schedule", "time"),
                ("scheduler_enabled", "true", "Enable background email and SAP sync scheduler", "schedule", "boolean"),
                ("history_retention_days", "7", "Days to retain closed PO history (7-15 days)", "general", "integer"),
                ("log_retention_days", "15", "ระยะเวลาจัดเก็บและแสดงผล Transaction Logs (วัน)", "general", "integer"),
                ("date_format", "dd/MM/yyyy", "System date display format", "general", "string"),
                ("app_base_url", "https://irm.windowasia.com", "System Base URL & Supplier Portal Domain", "general", "string"),
                ("sap_sync_mode", "outbound_agent", "SAP Sync Mode: 'outbound_agent' (Push via Python Script), 'sql' (Direct MS SQL), or 'api'", "sap", "string"),
                ("sap_ingest_token", "tok_irm_ingest_sec_8a39f029b4c12e87", "Secret Token for On-Premise Python Agent Ingestion", "sap", "string"),
                ("sap_agent_version", "1", "Current Version Number of On-Premise Agent Script", "sap", "integer"),
                ("sap_item_groups", "[113, 115]", "SAP Item Group Codes (113=FG-ALU, 115=FG-UPVC)", "sap", "json"),
                ("sap_host", "wa-dbs2.wa.net", "SAP B1 SQL Server Host / IP", "sap", "string"),
                ("sap_port", "1433", "SAP SQL Server Port", "sap", "integer"),
                ("sap_database", "SBO_COMPANY_DB", "SAP B1 Database Name", "sap", "string"),
                ("sap_user", "irm_readonly", "SAP SQL Read-Only Username", "sap", "string"),
                ("sap_password", "", "SAP SQL Read-Only Password", "sap", "string"),
                ("telegram_api_url", "https://api.telegram.org", "Telegram API Base URL", "telegram", "string"),
                ("telegram_bot_token", "8231754616:AAHcITgZR6_Gc8XJx-6Fxj-Cyy5bZZQG2hw", "Telegram Bot Token ID", "telegram", "string"),
                ("telegram_bot_username", "PRORGBOT", "Telegram Bot Username (without @) สำหรับ Deep Linking", "telegram", "string"),
                ("telegram_group_id", "-5394050672", "Telegram Group ID for Notifications", "telegram", "string"),
                ("telegram_morning_summary_enabled", "true", "เปิด/ปิดการส่งสรุปสถานะประจำวันเข้า Telegram (Morning Daily Briefing)", "telegram", "boolean"),
                ("telegram_inbound_dm_enabled", "false", "เปิด/ปิดส่ง Telegram DM สรุปยอดวัตถุดิบรายบุคคลตอนเช้า (Safeguard ช่วง Implement)", "telegram", "boolean"),
                ("telegram_inbound_dm_time", "07:30", "เวลากำหนดส่ง Telegram DM สรุปยอดวัตถุดิบรายบุคคล (HH:MM)", "telegram", "string"),
                ("qms_api_key", "irm_qms_secure_key_2026", "Secret API Key สำหรับระบบ QMS ดึงข้อมูล Confirmed Inbound Deliveries", "integration", "string"),
                ("pu_remind_mail_enabled", "false", "เปิด/ปิดระบบส่งอีเมลสรุปงานและของส่งวันนี้ให้จัดซื้อพร้อมแนบไฟล์ Excel", "email", "boolean"),
                ("pu_remind_mail_time", "08:30", "เวลาส่งอีเมลสรุปงานประจำวันให้จัดซื้อ (HH:MM)", "email", "string"),
                ("ad_gateway_url", "", "Active Directory Gateway API URL (e.g. https://192.168.12.11:3100/api/v2/login)", "ad", "string"),
                ("ad_app_id", "", "Application ID registered in AD Sync Agent registry.json", "ad", "string"),
                ("ad_secret_key", "", "Secret Key for AD Sync Agent Gateway", "ad", "string"),
                ("ad_forwarded_ip", "157.173.219.153", "Client Origin IP header (X-Forwarded-For) whitelisted on AD server", "ad", "string"),
                ("ad_enabled", "false", "เปิดใช้งานการตรวจสอบสิทธิ์ผ่าน Active Directory (AD Authentication)", "ad", "boolean"),
                ("management_api_key", "sec_irm_mgmt_9a4f21e8d3b76c501e4a", "Secret API Key สำหรับ Central Management App เรียกดูและระงับสิทธิ์บัญชีผู้ใช้", "integration", "string"),
                ("management_allowed_ips", "157.173.219.153", "รายการ IP ของ Central Management Server ที่อนุญาตให้ยิง API (คั่นด้วยจุลภาค หรือเว้นว่างเพื่อรับทุก IP)", "integration", "string"),
                # Central IAM SSO Integration Settings (ISO 27001 Zero .env)
                ("ciam_base_url", "https://ciam.windowasia.com", "Central IAM Engine Base URL (OIDC Issuer)", "central_iam", "string"),
                ("ciam_client_id", "irm-spoke-client", "Central IAM OIDC Client ID", "central_iam", "string"),
                ("ciam_client_secret", "sec_irm_oauth_secret_2026", "Central IAM OIDC Client Secret", "central_iam", "encrypted"),
                ("ciam_sso_enabled", "true", "สวิตช์หลักเปิด/ปิดการเข้าใช้งานด้วย Central IAM SSO", "central_iam", "boolean"),
                ("ciam_log_shipping_enabled", "true", "เปิด/ปิดการส่ง Audit & Security Logs ไปยัง Central IAM (/api/v1/logs/ingest) อัตโนมัติ", "central_iam", "boolean"),
                ("ciam_break_glass_active", "false", "โหมดปลดระบบฉุกเฉิน (สลับไปล็อกอินตรงด้วย AD Gateway หรือ Local)", "central_iam", "boolean"),
                ("ciam_ad_gateway_url", "http://192.168.12.11:3100", "URL เซิร์ฟเวอร์ AD Gateway ภายในองค์กรสำหรับโหมดฉุกเฉิน", "central_iam", "string"),
                ("ciam_auto_provision_group", "PU User", "กลุ่มสิทธิ์เริ่มต้นสำหรับพนักงานใหม่ที่ล็อกอินผ่าน SSO ครั้งแรก", "central_iam", "string"),
                ("ciam_session_ttl_minutes", "480", "อายุ Access Token ประจำระบบ IRM (นาที)", "central_iam", "integer"),
                ("ciam_idle_timeout_minutes", "30", "ระยะเวลาที่อนุญาตให้ผู้ใช้ไม่มีการใช้งาน (Idle Timeout) ก่อนตัดเซสชันอัตโนมัติ (นาที)", "central_iam", "integer"),
                ("ciam_idle_warning_seconds", "60", "ระยะเวลานับถอยหลังแจ้งเตือนก่อนตัดเซสชันอัตโนมัติ (วินาที)", "central_iam", "integer"),
                ("ciam_allowed_ips", "157.173.219.153", "IP ของเซิร์ฟเวอร์ Central IAM ที่อนุญาตให้เชื่อมต่อ (คั่นด้วยจุลภาค หรือเว้นว่างเพื่อรับทุก IP)", "central_iam", "string"),
                # In-App AI Copilot & MCP Tools Settings (v2.8.0 Standard - Zero .env)
                ("ai_copilot_enabled", "false", "สวิตช์หลักเปิด/ปิดการแสดงผลหน้า Chat หรือ Floating Widget ประจำระบบลูก", "ai_copilot", "boolean"),
                ("ai_provider", "google", "ผู้ให้บริการ AI: google, openai, anthropic, ollama, custom", "ai_copilot", "string"),
                ("ai_model", "gemini-2.5-flash", "รหัสโมเดล เช่น gemini-2.5-flash, gpt-4o-mini, claude-3-5-sonnet", "ai_copilot", "string"),
                ("ai_api_key", "", "API Key ของผู้ให้บริการ AI (Encrypted / Masked)", "ai_copilot", "encrypted"),
                ("ai_base_url", "", "Endpoint URL กำหนดเอง (สำหรับ Ollama หรือ Private LLM Proxy)", "ai_copilot", "string"),
                (
                    "ai_system_prompt",
                    "คุณคือผู้ช่วย AI อัจฉริยะประจำระบบ IRM (Incoming Raw Material Management System) ของบริษัท วินโดว์ เอเชีย จำกัด (มหาชน) มีหน้าที่ช่วยตรวจสอบ ค้นหา วิเคราะห์ และสรุปสถานะใบสั่งซื้อวัตถุดิบ (PO), กำหนดการส่งมอบ (Calendar & Receiving Checklist), ข้อมูลสินค้า (Item Master), และข้อมูลผู้ขาย (Supplier Master) แบบอ่านอย่างเดียว (Strict Read-Only) ภายใต้สิทธิ์ของผู้ใช้งานจริง ห้ามแก้ไข เพิ่ม หรือลบข้อมูลใดๆ ในระบบ และแสดงผลวันที่ในรูปแบบ dd/mm/yyyy เสมอ",
                    "ข้อความกำกับบทบาท หน้าที่ และข้อจำกัดความปลอดภัยของ AI ประจำระบบ IRM",
                    "ai_copilot",
                    "string",
                ),
                ("ai_allow_mcp_tools", "true", "สวิตช์อนุญาตให้ AI เรียกใช้งาน Central IAM และ IRM Read-Only MCP Tools", "ai_copilot", "boolean"),
            ]

            for key, val, desc, cat, dtype in settings_seed:
                stmt = select(SystemSetting).where(SystemSetting.key == key)
                if not (await session.execute(stmt)).scalar_one_or_none():
                    session.add(SystemSetting(key=key, value=val, description=desc, category=cat, data_type=dtype))
            await session.commit()

            # Fix/ensure correct categories for existing settings in case they were set to general
            from sqlalchemy import update
            for key, val, desc, cat, dtype in settings_seed:
                await session.execute(
                    update(SystemSetting)
                    .where(SystemSetting.key == key)
                    .values(category=cat)
                )

            # Ensure app_base_url points to https://irm.windowasia.com
            await session.execute(
                update(SystemSetting)
                .where(SystemSetting.key == "app_base_url", SystemSetting.value.like("%localhost%"))
                .values(value="https://irm.windowasia.com")
            )
            # Ensure Central IAM VPS origin IP (157.173.219.153) is present in non-empty IP whitelists
            for ip_key in ("management_allowed_ips", "ciam_allowed_ips"):
                row_ip = (await session.execute(select(SystemSetting).where(SystemSetting.key == ip_key))).scalar_one_or_none()
                if row_ip and row_ip.value:
                    raw_val = row_ip.value.strip()
                    if raw_val and raw_val != "*":
                        ips = [item.strip() for item in raw_val.split(",") if item.strip()]
                        if "157.173.219.153" not in ips:
                            ips.insert(0, "157.173.219.153")
                            row_ip.value = ",".join(ips)
            await session.commit()
            print("✅ Step 3: System Settings seeded and categories verified.")
    except Exception as e:
        print(f"⚠️ Step 3 Error: {e}")


if __name__ == "__main__":
    asyncio.run(seed_data())
