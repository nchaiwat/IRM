"""
Telegram Notification Service — Standard Header Template and Centralized Incident Alerting for IRM.
Header Standard:
IRM System
📦 IRM System · 19 ส.ค. 2569 11:35 น.
────────────────────────────────
🚀 [Topic]
"""

import html
import httpx
from typing import Any
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.system_setting import SystemSetting
from app.models.po import POHeader, POItem
from app.services.log_service import record_transaction_log
from app.utils.url_guard import validate_outbound_url


THAI_MONTHS_SHORT = [
    "", "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
    "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
]


def format_thai_now() -> str:
    """Format current datetime in Thai Buddhist Era: 19 ส.ค. 2569 11:35 น."""
    tz_bkk = timezone(timedelta(hours=7))
    now = datetime.now(tz_bkk)
    thai_year = now.year + 543
    month_name = THAI_MONTHS_SHORT[now.month]
    return f"{now.day} {month_name} {thai_year} {now.strftime('%H:%M')} น."


def format_telegram_header(topic: str) -> str:
    """Create standardized header requested by User: 📦 IRM System · วันที่ เวลา + Line + Topic."""
    time_str = format_thai_now()
    header = (
        f"📦 <b>IRM System</b> · {time_str}\n"
        "────────────────────────────\n"
        f"{topic}"
    )
    return header


async def send_telegram_message_detailed(
    db: AsyncSession,
    message_text: str,
    category: str = "telegram_alert",
    chat_id: str | None = None
) -> tuple[bool, str]:
    """
    Sends message to configured Telegram Group or specific user DM with detailed error diagnostics.
    Returns (success: bool, detail_message: str).
    """
    try:
        settings_rows = (await db.execute(select(SystemSetting).where(SystemSetting.category == "telegram"))).scalars().all()
        s_map = {s.key: s.value for s in settings_rows}

        bot_token = s_map.get("telegram_bot_token") or "8231754616:AAHcITgZR6_Gc8XJx-6Fxj-Cyy5bZZQG2hw"
        target_chat = (chat_id or "").strip() or s_map.get("telegram_group_id") or "-5394050672"
        api_url = s_map.get("telegram_api_url") or "https://api.telegram.org"

        if not bot_token:
            return False, "ยังไม่ได้กำหนดค่า Telegram Bot Token ในระบบ (กรุณาระบุใน System Settings)"
        if not target_chat:
            return False, "ยังไม่ได้ระบุ Telegram Chat ID ผู้รับ"

        validated_api_url = validate_outbound_url(
            api_url.rstrip("/"), allowed_hosts={"api.telegram.org"}, require_https=True
        )
        endpoint = f"{validated_api_url}/bot{bot_token}/sendMessage"
        payload = {
            "chat_id": target_chat,
            "text": message_text,
            "parse_mode": "HTML",
            "disable_web_page_preview": True,
        }

        async with httpx.AsyncClient(timeout=10.0, follow_redirects=False) as client:
            res = await client.post(endpoint, json=payload)
            data = res.json() if res.headers.get("content-type", "").startswith("application/json") else {}

            is_group = str(target_chat).startswith("-")
            default_action = "telegram_broadcast" if is_group else "telegram_dm"

            if res.status_code == 200 and data.get("ok"):
                await record_transaction_log(
                    category=category,
                    action=default_action,
                    status="SUCCESS",
                    message="ส่งแจ้งเตือน Telegram สำเร็จ",
                    details=f"To: {target_chat} | {message_text[:250]}",
                    db=None,
                )
                return True, "ส่งข้อความ Telegram สำเร็จแล้ว"
            else:
                desc = data.get("description") or res.text or f"HTTP {res.status_code}"
                
                # Humanize common Telegram API errors for Thai users
                if res.status_code == 401 or "unauthorized" in desc.lower():
                    human_err = f"Telegram Bot Token ไม่ถูกต้องหรือถูกเพิกถอน (401 Unauthorized: {desc})"
                elif "bot was blocked by the user" in desc.lower() or "user is deactivated" in desc.lower():
                    human_err = (
                        f"Telegram ปฏิเสธ ({res.status_code}): ผู้รับ (Chat ID: {target_chat}) ได้บล็อกบอท (Blocked) หรือปิดบัญชี Telegram "
                        f"กรุณาให้ผู้ใช้เปิด Telegram และยกเลิกการบล็อกบอท IRM ก่อน"
                    )
                elif "chat not found" in desc.lower() or "bot can't initiate conversation with a user" in desc.lower() or res.status_code == 403:
                    if is_group:
                        human_err = (
                            f"ไม่พบกลุ่ม Telegram (Group ID: {target_chat}) — "
                            f"กรุณาตรวจสอบว่าได้เชิญ Bot เข้ากลุ่มและตั้งสิทธิ์ส่งข้อความเรียบร้อยแล้วหรือไม่"
                        )
                    else:
                        human_err = (
                            f"ไม่พบการสนทนากับ Chat ID: {target_chat} (Telegram: {desc}) — "
                            f"สาเหตุหลัก: ผู้รับยังไม่เคยกดเริ่มคุย (/start) กับบอทตัวนี้ของ IRM ใน Telegram "
                            f"(กรุณาให้ผู้รับค้นหาบอท IRM แล้วกดปุ่ม /start ก่อน 1 ครั้ง) "
                            f"หรือหากใช้ Chat ID เดียวกับระบบอื่น ให้ตรวจสอบว่า Bot Token ในหน้า Settings ตรงกับบอทตัวที่ผู้ใช้เคยเริ่มคุยหรือไม่"
                        )
                elif "can't parse entities" in desc.lower():
                    human_err = f"รูปแบบ HTML ในข้อความผิดพลาด: {desc}"
                else:
                    human_err = f"Telegram API Error ({res.status_code}): {desc}"

                print(f"Telegram API Error: {human_err}")
                await record_transaction_log(
                    category=category,
                    action=default_action,
                    status="ERROR",
                    message="ส่งแจ้งเตือน Telegram ล้มเหลว",
                    details=f"To: {target_chat} | Error: {human_err}",
                    db=None,
                )
                return False, human_err
    except Exception as e:
        err_msg = f"การเชื่อมต่อ Telegram API ล้มเหลว: {str(e)}"
        print(err_msg)
        return False, err_msg


async def send_telegram_message(
    db: AsyncSession,
    message_text: str,
    category: str = "telegram_alert",
    chat_id: str | None = None
) -> bool:
    """Send message to configured Telegram Group or specific user DM with fallback and transaction logging."""
    success, _ = await send_telegram_message_detailed(db, message_text, category, chat_id)
    return success


# ----------------------------------------------------
# 1. Incident: SAP Sync Completed or Failed
# ----------------------------------------------------
async def send_telegram_sap_sync(
    db: AsyncSession,
    po_count: int,
    item_count: int,
    closed_count: int,
    success: bool = True,
    error_msg: str | None = None
):
    if success:
        topic = "🔄 <b>การ Sync ข้อมูลจาก SAP B1 สำเร็จ</b>"
        body = (
            f"• 📑 <b>จำนวน PO ที่นำเข้า/อัปเดต:</b> {po_count:,} เลขที่ PO\n"
            f"• 📦 <b>จำนวนรายการวัตถุดิบ:</b> {item_count:,} รายการ\n"
            f"• 📥 <b>ปิดยอดรับเข้าคลังครบแล้ว:</b> {closed_count:,} รายการ\n"
            "• ⚡ <b>สถานะ:</b> ข้อมูลในระบบ IRM เป็นปัจจุบันเรียบร้อยแล้ว"
        )
    else:
        topic = "🚨 <b>แจ้งเตือน: การ Sync ข้อมูล SAP ล้มเหลว</b>"
        body = (
            "• ⚠️ <b>สาเหตุ:</b> ไม่สามารถเชื่อมต่อฐานข้อมูล SAP B1 ได้\n"
            f"• 📝 <b>รายละเอียด:</b> <code>{error_msg or 'Connection Timeout'}</code>\n"
            "• 🔧 <b>คำแนะนำ:</b> กรุณาตรวจสอบการตั้งค่า Connection ใน System Setting"
        )
    
    full_msg = f"{format_telegram_header(topic)}\n\n{body}"
    await send_telegram_message(db, full_msg, category="sap_sync")


# ----------------------------------------------------
# 2. Incident: Email Broadcast to Suppliers
# ----------------------------------------------------
async def send_telegram_email_broadcast(
    db: AsyncSession,
    total_sent: int,
    total_items: int,
    missing_sup_list: list[str],
    expiry_str: str,
    round_name: str = "ประจำรอบ",
    total_suppliers: int = 0,
    total_pos: int = 0,
):
    topic = f"📬 <b>รายงานการกระจาย Email แจ้งเตือน Supplier ({round_name})</b>"
    total_sup_val = total_suppliers or total_sent
    pct = (total_sent / total_sup_val * 100) if total_sup_val > 0 else 100.0

    body = (
        f"• 🏢 <b>บริษัทที่ส่งสำเร็จ:</b> {total_sent:,} บริษัท"
    )
    if total_pos > 0 or total_items > 0:
        body += f" (รวม {total_pos:,} PO / {total_items:,} รายการ)"
    body += f"\n• ⏳ <b>กำหนดเวลาตอบกลับ:</b> ภายในวันที่ {expiry_str}\n"

    if missing_sup_list:
        missing_preview = ", ".join(missing_sup_list[:4])
        if len(missing_sup_list) > 4:
            missing_preview += f" และอีก {len(missing_sup_list)-4} ราย"
        body += f"• ⚠️ <b>Supplier ที่ยังไม่มี Email:</b> {len(missing_sup_list)} บริษัท ({missing_preview})\n"
    else:
        body += "• ✅ <b>สถานะ Email:</b> Supplier ทุกรายมี Email ครบถ้วน\n"

    body += (
        f"\n📊 <b>[สถานะการส่ง]</b>\n"
        f"• ส่งสำเร็จ: {total_sent:,}/{total_sup_val:,} บริษัท ({pct:.1f}%)\n"
        "• ระบบล็อกข้อมูลเพื่อรอ Supplier ตอบกลับเรียบร้อยแล้ว"
    )
    full_msg = f"{format_telegram_header(topic)}\n\n{body}"
    await send_telegram_message(db, full_msg, category="supplier_email")


# ----------------------------------------------------
# 3. Incident: Supplier Responded via Portal
# ----------------------------------------------------
async def send_telegram_supplier_response(
    db: AsyncSession,
    supplier_code: str,
    supplier_name: str,
    po_number: str | None,
    item_count: int,
    summary_lines: list[str] | None = None
):
    topic = "🟢 <b>Supplier ยืนยันกำหนดส่งวัตถุดิบผ่าน Portal</b>"
    body = (
        f"• 🏢 <b>ผู้จำหน่าย:</b> {supplier_name} ({supplier_code})\n"
        f"• 📑 <b>เลขที่ PO:</b> {po_number or 'ทุกใบสั่งซื้อที่เปิดค้าง'}\n"
        f"• 📦 <b>จำนวนที่ตอบกลับ:</b> {item_count} รายการ\n"
    )
    if summary_lines:
        body += "• 🚚 <b>สรุปกำหนดส่งมอบ:</b>\n"
        for line in summary_lines[:3]:
            body += f"   - {line}\n"
        if len(summary_lines) > 3:
            body += f"   - และอีก {len(summary_lines)-3} รายการ...\n"
    
    body += "• 💻 <b>ขั้นตอนถัดไป:</b> ฝ่ายจัดซื้อสามารถเข้าตรวจสอบที่หน้า Operation"
    full_msg = f"{format_telegram_header(topic)}\n\n{body}"
    await send_telegram_message(db, full_msg, category="supplier_portal")


# ----------------------------------------------------
# 4. Incident: Lead Time & Upcoming Delivery Alert
# ----------------------------------------------------
async def send_telegram_lead_time_alert(
    db: AsyncSession,
    alert_items: list[dict]
):
    if not alert_items:
        return
    topic = "⏰ <b>แจ้งเตือนวัตถุดิบใกล้ถึงกำหนดส่งมอบ (Upcoming Inbound)</b>"
    body = f"• 📋 <b>พบรายการใกล้กำหนดส่ง:</b> {len(alert_items)} รายการ\n"
    body += "• 🚚 <b>รายการนัดหมายส่งมอบ:</b>\n"
    for it in alert_items[:4]:
        body += f"   - 📦 <b>{it['item_code']}</b>: นัดส่ง {it['est_date']} ({it['qty']:,} {it['unit']}) จาก {it['supplier_name']}\n"
    if len(alert_items) > 4:
        body += f"   - และอีก {len(alert_items)-4} รายการ...\n"
    body += "• 🏢 <b>คำแนะนำ:</b> แผนกจัดซื้อและคลังสินค้าโปรดเตรียมพื้นที่รับมอบ"
    full_msg = f"{format_telegram_header(topic)}\n\n{body}"
    await send_telegram_message(db, full_msg, category="telegram_alert")


# ----------------------------------------------------
# 5. Incident: Critical Overdue Alert
# ----------------------------------------------------
async def send_telegram_overdue_alert(
    db: AsyncSession,
    overdue_items: list[dict]
):
    if not overdue_items:
        return
    topic = "🚨 <b>แจ้งเตือนด่วน: รายการวัตถุดิบเกินกำหนดส่ง (Critical Overdue)</b>"
    body = (
        f"• ⚠️ <b>จำนวนรายการค้างเลย Due Date:</b> {len(overdue_items)} รายการ\n"
        "• 🔥 <b>รายการที่มีความเสี่ยงกระทบสายผลิต:</b>\n"
    )
    for it in overdue_items[:4]:
        body += f"   - 📦 <b>{it['item_code']}</b> (PO {it['po_number']}): เกินกำหนด {it['days_over']} วัน (จัดซื้อ: {it['buyer_name']})\n"
    if len(overdue_items) > 4:
        body += f"   - และอีก {len(overdue_items)-4} รายการ...\n"
    body += "• 📞 <b>คำแนะนำ:</b> เจ้าหน้าที่จัดซื้อโปรดเร่งติดตาม Supplier ด่วน"
    full_msg = f"{format_telegram_header(topic)}\n\n{body}"
    await send_telegram_message(db, full_msg, category="telegram_alert")


# ----------------------------------------------------
# 6. Incident: Buyer Manual Unlock / Override Audit
# ----------------------------------------------------
async def send_telegram_buyer_unlock(
    db: AsyncSession,
    po_number: str,
    item_code: str,
    user_name: str,
    reason: str | None = None
):
    topic = "🔓 <b>แจ้งเตือนการปลดล็อครายการโดยฝ่ายจัดซื้อ (Unlock Override)</b>"
    body = (
        f"• 📑 <b>เลขที่ PO:</b> {po_number}\n"
        f"• 📦 <b>รหัสสินค้า:</b> {item_code}\n"
        f"• 👤 <b>ผู้ทำรายการ:</b> คุณ{user_name}\n"
        f"• 📝 <b>เหตุผล/หมายเหตุ:</b> {reason or 'จัดซื้อดึงกลับมาบริหารและระบุวันส่งเอง'}\n"
        "• 🛡️ <b>ระบบ:</b> บันทึกประวัติใน Transaction & Audit Trail เรียบร้อยแล้ว"
    )
    full_msg = f"{format_telegram_header(topic)}\n\n{body}"
    await send_telegram_message(db, full_msg, category="system_audit")


# ----------------------------------------------------
# 7. Daily 08:00 AM Morning Summary Briefing
# ----------------------------------------------------
async def send_telegram_morning_summary(db: AsyncSession) -> dict:
    """
    Daily Morning Briefing at 08:00 AM:
    Dashboard:
      1. PO เข้าใหม่ x PO (y รายการ)
      2. PO ทั้งหมด x PO (y รายการ)
      3. Item ยังไม่ยืนยัน x รายการ
      4. Item ที่ Sup ตอบกลับแล้ว x รายการ
      5. Item ที่จะส่งภายใน 7 วันและยังไม่ได้ยืนยัน x รายการ
    Item Master:
      1. Item เพิ่มใหม่ x รายการ
      2. Item ยังไม่ยืนยัน x รายการ
    Supplier Master:
      1. Supplier เพิ่มใหม่ x รายชื่อ
      2. Supplier ยังไม่มี Email x รายชื่อ
      3. Supplier รอการตอบกลับ x รายชื่อ
    History:
      1. Item ปิดยอดใหม่วันนี้ x รายการ
      2. Item พ้นระยะจัดเก็บ (เกิน 7 วัน) x รายการ
      3. Item ในประวัติคงเหลือ x รายการ
    """
    from datetime import datetime, timezone, timedelta
    from zoneinfo import ZoneInfo
    from sqlalchemy import func, distinct, select, or_, and_
    from app.models.po import POHeader, POItem
    from app.models.master import ItemMaster, SupplierMaster

    bkk_tz = ZoneInfo("Asia/Bangkok")
    now_bkk = datetime.now(bkk_tz)
    today_bkk_date_str = now_bkk.strftime("%d/%m/%Y")
    
    now_dt = datetime.now(timezone.utc)
    start_today = now_dt.replace(hour=0, minute=0, second=0, microsecond=0)
    end_7days = start_today + timedelta(days=7, hours=23, minutes=59, seconds=59)

    try:
        # 1. Dashboard / Operation Queries
        stmt_new = (
            select(func.count(distinct(POHeader.po_number)), func.count(POItem.id))
            .join(POHeader, POItem.po_header_id == POHeader.id)
            .where(POItem.is_new == True, POItem.status != "closed")
        )
        res_new = (await db.execute(stmt_new)).first()
        new_pos = res_new[0] or 0 if res_new else 0
        new_items = res_new[1] or 0 if res_new else 0

        stmt_open = (
            select(func.count(distinct(POHeader.po_number)), func.count(POItem.id))
            .join(POHeader, POItem.po_header_id == POHeader.id)
            .where(POHeader.status == "O", POItem.status != "closed")
        )
        res_open = (await db.execute(stmt_open)).first()
        total_open_pos = res_open[0] or 0 if res_open else 0
        total_open_items = res_open[1] or 0 if res_open else 0

        stmt_unconfirmed = (
            select(func.count(distinct(POHeader.po_number)), func.count(POItem.id))
            .join(POHeader, POItem.po_header_id == POHeader.id)
            .where(POHeader.status == "O", POItem.status != "closed", POItem.status != "confirmed")
        )
        res_unconf = (await db.execute(stmt_unconfirmed)).first()
        unconf_pos = res_unconf[0] or 0 if res_unconf else 0
        unconfirmed_items = res_unconf[1] or 0 if res_unconf else 0

        stmt_sup_resp = (
            select(func.count(distinct(POHeader.po_number)), func.count(POItem.id))
            .join(POHeader, POItem.po_header_id == POHeader.id)
            .where(POHeader.status == "O", POItem.status == "supplier_responded")
        )
        res_sup = (await db.execute(stmt_sup_resp)).first()
        sup_resp_pos = res_sup[0] or 0 if res_sup else 0
        sup_responded_items = res_sup[1] or 0 if res_sup else 0

        stmt_upcoming_unconfirmed = (
            select(func.count(distinct(POHeader.po_number)), func.count(POItem.id))
            .join(POHeader, POItem.po_header_id == POHeader.id)
            .where(POHeader.status == "O")
            .where(POItem.status != "closed")
            .where(POItem.status != "confirmed")
            .where(
                or_(
                    and_(POItem.estimate_date >= start_today, POItem.estimate_date <= end_7days),
                    and_(POItem.estimate_date.is_(None), POItem.due_date >= start_today, POItem.due_date <= end_7days),
                )
            )
        )
        res_up = (await db.execute(stmt_upcoming_unconfirmed)).first()
        upcoming_pos = res_up[0] or 0 if res_up else 0
        upcoming_unconfirmed_7d = res_up[1] or 0 if res_up else 0

        # 2. Item Master Queries
        stmt_new_items = select(func.count(ItemMaster.id)).where(ItemMaster.is_new == True)
        new_item_master_count = (await db.execute(stmt_new_items)).scalar_one() or 0

        stmt_unconf_items = select(func.count(ItemMaster.id)).where(ItemMaster.is_new == True)
        unconf_item_master_count = (await db.execute(stmt_unconf_items)).scalar_one() or 0

        # 3. Supplier Master Queries
        stmt_new_sups = select(func.count(SupplierMaster.id)).where(SupplierMaster.is_new == True)
        new_sup_master_count = (await db.execute(stmt_new_sups)).scalar_one() or 0

        stmt_no_email = select(func.count(SupplierMaster.id)).where(
            or_(SupplierMaster.email.is_(None), SupplierMaster.email == "", SupplierMaster.email == "-")
        )
        no_email_sup_count = (await db.execute(stmt_no_email)).scalar_one() or 0

        stmt_awaiting_sup = (
            select(func.count(distinct(POHeader.supplier_code)))
            .join(POItem, POItem.po_header_id == POHeader.id)
            .where(POHeader.status == "O", POItem.status != "closed", POItem.status != "confirmed")
        )
        awaiting_sup_count = (await db.execute(stmt_awaiting_sup)).scalar_one() or 0

        # 4. History Queries
        stmt_closed_today = (
            select(func.count(distinct(POHeader.po_number)), func.count(POItem.id))
            .join(POHeader, POItem.po_header_id == POHeader.id)
            .where(
                POItem.status == "closed",
                POItem.closed_at >= (start_today - timedelta(hours=4))
            )
        )
        res_cl_today = (await db.execute(stmt_closed_today)).first()
        closed_today_pos = res_cl_today[0] or 0 if res_cl_today else 0
        closed_today_count = res_cl_today[1] or 0 if res_cl_today else 0

        stmt_purged = (
            select(func.count(distinct(POHeader.po_number)), func.count(POItem.id))
            .join(POHeader, POItem.po_header_id == POHeader.id)
            .where(
                POItem.status == "closed",
                POItem.closed_at < (start_today - timedelta(days=7))
            )
        )
        res_purged = (await db.execute(stmt_purged)).first()
        retention_purged_pos = res_purged[0] or 0 if res_purged else 0
        retention_purged_count = res_purged[1] or 0 if res_purged else 0

        stmt_total_hist = (
            select(func.count(distinct(POHeader.po_number)), func.count(POItem.id))
            .join(POHeader, POItem.po_header_id == POHeader.id)
            .where(POItem.status == "closed")
        )
        res_hist = (await db.execute(stmt_total_hist)).first()
        total_history_pos = res_hist[0] or 0 if res_hist else 0
        total_history_count = res_hist[1] or 0 if res_hist else 0

        topic = f"🌅 <b>สรุปสถานะระบบ IRM ประจำวัน ({today_bkk_date_str})</b>"
        body = (
            "📊 <b>[สถานะใบสั่งซื้อ & รายการส่งมอบ]</b>\n"
            f"• PO เข้าใหม่: {new_pos:,} PO ({new_items:,} รายการ)\n"
            f"• PO ทั้งหมดที่เปิดอยู่: {total_open_pos:,} PO ({total_open_items:,} รายการ)\n"
            f"• Item ยังไม่ยืนยัน: {unconf_pos:,} PO ({unconfirmed_items:,} รายการ)\n"
            f"• Item ที่ Sup ตอบกลับแล้ว: {sup_resp_pos:,} PO ({sup_responded_items:,} รายการ)\n"
            f"• Item ส่งใน 7 วัน (ยังไม่ยืนยัน): {upcoming_pos:,} PO ({upcoming_unconfirmed_7d:,} รายการ)\n\n"
            "📦 <b>[Item Master]</b>\n"
            f"• Item เพิ่มใหม่: {new_item_master_count:,} รายการ\n"
            f"• Item ยังไม่ยืนยัน: {unconf_item_master_count:,} รายการ\n\n"
            "🏢 <b>[Supplier Master]</b>\n"
            f"• Supplier เพิ่มใหม่: {new_sup_master_count:,} รายชื่อ\n"
            f"• Supplier ยังไม่มี Email: {no_email_sup_count:,} รายชื่อ\n"
            f"• Supplier รอการตอบกลับ: {awaiting_sup_count:,} รายชื่อ\n\n"
            "📜 <b>[History (ประวัติปิดยอด)]</b>\n"
            f"• Item ปิดยอดใหม่วันนี้: {closed_today_pos:,} PO ({closed_today_count:,} รายการ)\n"
            f"• Item พ้นระยะจัดเก็บ (เกิน 7 วัน): {retention_purged_pos:,} PO ({retention_purged_count:,} รายการ)\n"
            f"• Item ในประวัติคงเหลือ: {total_history_pos:,} PO ({total_history_count:,} รายการ)"
        )
        full_msg = f"{format_telegram_header(topic)}\n\n{body}"
        res = await send_telegram_message(db, full_msg, category="morning_summary")
        return {
            "success": res,
            "new_pos": new_pos,
            "new_items": new_items,
            "total_open_pos": total_open_pos,
            "total_open_items": total_open_items,
            "unconfirmed_items": unconfirmed_items,
            "sup_responded_items": sup_responded_items,
            "upcoming_unconfirmed_7d": upcoming_unconfirmed_7d,
        }
    except Exception as e:
        await record_transaction_log(
            category="morning_summary",
            action="telegram_broadcast",
            status="ERROR",
            message=f"ส่งสรุปสถานะประจำวันล้มเหลว: {str(e)}",
            details=str(e),
            db=db,
        )
        raise e


# ----------------------------------------------------
# 8. Incident: QMS API Pull Delivery Schedule Alert
# ----------------------------------------------------
async def send_telegram_qms_pull(
    db: AsyncSession,
    item_count: int,
    client_ip: str,
    date_from: str | None = None,
    date_to: str | None = None,
    success: bool = True,
    error_msg: str | None = None
):
    if success:
        topic = "🔍 <b>QMS ดึงข้อมูลแผนส่งมอบ (Inbound Schedule Sync)</b>"
        date_range_str = f"{date_from} ถึง {date_to}" if (date_from and date_to) else "ทุกช่วงเวลาที่ Confirmed"
        body = (
            "• 🏢 <b>ระบบปลายทาง:</b> QMS (Quality Management System)\n"
            f"• 📦 <b>ข้อมูลที่ส่งออก:</b> {item_count:,} รายการ (เฉพาะรายการที่ Confirmed แล้ว)\n"
            f"• 📅 <b>ช่วงวันที่ส่งมอบ:</b> {date_range_str}\n"
            f"• 🌐 <b>Client IP:</b> <code>{client_ip}</code>\n"
            "• ⚡ <b>สถานะ:</b> 200 OK (ส่งมอบข้อมูลสำเร็จ)"
        )
    else:
        topic = "🚨 <b>แจ้งเตือน: QMS API Authentication Failed</b>"
        body = (
            f"• ⚠️ <b>สาเหตุ:</b> {error_msg or 'API Key ไม่ถูกต้อง'}\n"
            f"• 🌐 <b>Client IP:</b> <code>{client_ip}</code>\n"
            "• 🛡️ <b>ระบบความปลอดภัย:</b> ปฏิเสธการเข้าถึง (401 Unauthorized)"
        )
    full_msg = f"{format_telegram_header(topic)}\n\n{body}"
    await send_telegram_message(db, full_msg, category="qms_export")


# ----------------------------------------------------
# 9. Daily Inbound Direct Message (DM) to Non-PU Staff per Assigned Item Groups
# ----------------------------------------------------
async def send_user_inbound_daily_dm(
    db: AsyncSession,
    user: Any,
    target_date: datetime | None = None,
    override_chat_id: str | None = None,
) -> dict:
    """
    Generates and sends a personalized Daily Inbound Summary DM to a specific user
    filtered by their assigned item groups (user.allowed_item_groups).
    """
    target_chat = (override_chat_id or user.telegram_chat_id or "").strip()
    if not target_chat:
        return {"success": False, "message": f"ผู้ใช้ {user.username} ยังไม่ได้ระบุ Telegram Chat ID"}

    try:
        bkk_tz = ZoneInfo("Asia/Bangkok")
        now_bkk = target_date.astimezone(bkk_tz) if target_date else datetime.now(bkk_tz)
        today_date_str = now_bkk.strftime("%d/%m/%Y")
        thai_weekdays = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"]
        weekday_thai = thai_weekdays[now_bkk.weekday()]

        today_d = now_bkk.date()
        next_3d = today_d + timedelta(days=3)

        # Determine assigned item groups
        raw_groups = (user.allowed_item_groups or "*").strip()
        is_all_groups = raw_groups in ("*", "", "all", "ALL")
        allowed_list = [g.strip() for g in raw_groups.split(",") if g.strip()] if not is_all_groups else []

        # Query active items: open in SAP (POHeader.status == 'O') and not closed in IRM
        stmt = (
            select(POItem, POHeader)
            .join(POHeader, POItem.po_header_id == POHeader.id)
            .where(POHeader.status == "O", POItem.status != "closed")
        )

        if not is_all_groups and allowed_list:
            stmt = stmt.where(POItem.item_group.in_(allowed_list))

        rows = (await db.execute(stmt)).all()

        today_inbounds = []
        next_3d_inbounds = []
        overdue_items = []

        for po_item, po_header in rows:
            eff_date = po_item.estimate_date or po_item.due_date
            if not eff_date:
                continue

            # normalize to date
            if isinstance(eff_date, datetime):
                if eff_date.tzinfo is None:
                    eff_date_bkk = eff_date.replace(tzinfo=bkk_tz)
                else:
                    eff_date_bkk = eff_date.astimezone(bkk_tz)
                eff_d = eff_date_bkk.date()
            else:
                eff_d = eff_date

            # Check today
            if eff_d == today_d:
                today_inbounds.append((po_item, po_header))
            # Check next 3 days (from tomorrow to +3 days)
            elif today_d < eff_d <= next_3d:
                next_3d_inbounds.append((po_item, po_header))
            # Check overdue (before today and not confirmed / not closed)
            elif eff_d < today_d and po_item.status != "confirmed":
                overdue_items.append((po_item, po_header))

        group_display_name = "ทุกกลุ่มสินค้า (Overall)" if is_all_groups else ", ".join(allowed_list)

        # Build Message
        topic = "🌅 <b>สรุปยอดวัตถุดิบขาเข้าประจำวัน</b>"
        user_dept_str = f" ({html.escape(user.department)})" if user.department else ""
        msg_lines = [
            format_telegram_header(topic),
            "",
            f"👤 <b>เรียน:</b> คุณ{html.escape(user.full_name)}{user_dept_str}",
            f"🏷️ <b>กลุ่มสินค้า:</b> <code>{html.escape(group_display_name)}</code>",
            f"📅 <b>ประจำวัน{weekday_thai}ที่ {today_date_str}</b>",
            "────────────────────────────",
            "",
            f"🚚 <b>สินค้ามีนัดส่งเข้า \"วันนี้\": {len(today_inbounds):,} รายการ</b>",
        ]

        if today_inbounds:
            for it, hdr in today_inbounds[:6]:
                unit_str = it.unit or "หน่วย"
                raw_qty = it.estimate_qty or it.remaining_qty or it.quantity
                est_qty_str = f"{raw_qty:,.0f}" if isinstance(raw_qty, (int, float)) and raw_qty.is_integer() else f"{raw_qty:,.2f}".rstrip('0').rstrip('.')
                sup_name = hdr.supplier_name or hdr.supplier_code or "ไม่ระบุผู้ขาย"
                if len(sup_name) > 22:
                    sup_name = sup_name[:20] + ".."
                msg_lines.append(
                    f"• 📦 <code>{html.escape(it.item_code)}</code> ({est_qty_str} {html.escape(unit_str)})\n"
                    f"   └ {html.escape(it.item_name)}\n"
                    f"   └ 🏢 <i>{html.escape(sup_name)}</i>"
                )
            if len(today_inbounds) > 6:
                msg_lines.append(f"• <i>...และรายการอื่นๆ อีก {len(today_inbounds) - 6} รายการ</i>")
        else:
            msg_lines.append("• <i>ไม่มีรายการวัตถุดิบนัดส่งมอบเข้าโรงงานในวันนี้</i>")

        msg_lines.append("")
        total_qty_3d = sum(it.estimate_qty or it.remaining_qty or it.quantity for it, _ in next_3d_inbounds)
        total_qty_str = f"{total_qty_3d:,.0f}" if isinstance(total_qty_3d, (int, float)) and total_qty_3d.is_integer() else f"{total_qty_3d:,.2f}".rstrip('0').rstrip('.')
        msg_lines.append(f"📅 <b>กำหนดส่งใน 3 วันข้างหน้า:</b> {len(next_3d_inbounds):,} รายการ (รวม {total_qty_str} หน่วย)")

        if overdue_items:
            msg_lines.append(f"⚠️ <b>ค้างส่งเกินกำหนด (Overdue):</b> <b>{len(overdue_items):,} รายการ</b>")
            for it, hdr in overdue_items[:3]:
                po_num = hdr.po_number if hdr else "N/A"
                msg_lines.append(f"• ⚠️ <code>{html.escape(it.item_code)}</code> (PO {html.escape(str(po_num))}) — {html.escape(it.item_name[:25])}")
            if len(overdue_items) > 3:
                msg_lines.append(f"• <i>...และค้างส่งอื่นๆ อีก {len(overdue_items) - 3} รายการ</i>")
        else:
            msg_lines.append("⚠️ <b>ค้างส่งเกินกำหนด (Overdue):</b> 0 รายการ (สถานะปกติ)")

        msg_lines.append("")
        msg_lines.append("────────────────────────────")
        msg_lines.append("📋 <a href=\"https://irm.windowasia.com/receiving-checklist\">เปิดใบตรวจรับสินค้า (Receiving Checklist)</a>")
        msg_lines.append("📅 <a href=\"https://irm.windowasia.com/calendar\">เปิดดูปฏิทินรอบส่ง (Calendar)</a>")

        full_text = "\n".join(msg_lines)

        success, msg_detail = await send_telegram_message_detailed(
            db=db,
            message_text=full_text,
            category="telegram_inbound_dm",
            chat_id=target_chat
        )

        return {
            "success": success,
            "user_id": user.id,
            "username": user.username,
            "full_name": user.full_name,
            "chat_id": target_chat,
            "group_display": group_display_name,
            "today_count": len(today_inbounds),
            "next_3d_count": len(next_3d_inbounds),
            "next_7d_count": len(next_3d_inbounds),
            "overdue_count": len(overdue_items),
            "message": f"ส่งข้อความ Telegram DM หา {user.full_name} สำเร็จ" if success else msg_detail
        }
    except Exception as e:
        err_msg = f"เกิดข้อผิดพลาดในการประมวลผลข้อมูล Inbound DM: {str(e)}"
        print(err_msg)
        return {
            "success": False,
            "message": err_msg
        }


async def send_batch_inbound_daily_dms(db: AsyncSession) -> dict:
    """
    Sends personalized Inbound Daily DMs to all active users who have
    telegram_chat_id and telegram_inbound_notify enabled.
    Checks master safeguard setting 'telegram_inbound_dm_enabled'.
    """
    # Check safeguard
    stmt_setting = select(SystemSetting).where(SystemSetting.key == "telegram_inbound_dm_enabled")
    setting_row = (await db.execute(stmt_setting)).scalar_one_or_none()
    is_enabled = setting_row and setting_row.value.lower() in ("true", "1", "yes")

    if not is_enabled:
        return {
            "status": "skipped",
            "message": "Telegram Inbound DM is disabled (telegram_inbound_dm_enabled=false). Safeguard locked during implementation."
        }

    from app.models.user import User
    stmt_users = (
        select(User)
        .where(
            User.is_active == True,
            User.telegram_chat_id.isnot(None),
            User.telegram_chat_id != "",
            User.telegram_inbound_notify == True
        )
    )
    users = (await db.execute(stmt_users)).scalars().all()

    sent_count = 0
    fail_count = 0
    results = []

    for u in users:
        res = await send_user_inbound_daily_dm(db, u)
        if res.get("success"):
            sent_count += 1
        else:
            fail_count += 1
        results.append(res)

    return {
        "status": "success",
        "total_users": len(users),
        "sent": sent_count,
        "failed": fail_count,
        "details": results
    }



