"""
Database Migration: Add transaction_logs.ip_address (NOT NULL + idx_trans_logs_ip)
and seed configurable idle timeout keys in system_settings.
Part of Enterprise Central IAM Integration v2.15.0.
"""

import asyncio
from sqlalchemy import text
from app.database import engine


async def run_migration():
    statements = [
        "ALTER TABLE transaction_logs ADD COLUMN IF NOT EXISTS ip_address VARCHAR(50) DEFAULT '127.0.0.1 (SYSTEM)';",
        "UPDATE transaction_logs SET ip_address = '127.0.0.1 (SYSTEM)' WHERE ip_address IS NULL OR TRIM(ip_address) = '';",
        "ALTER TABLE transaction_logs ALTER COLUMN ip_address SET DEFAULT '127.0.0.1 (SYSTEM)';",
        "ALTER TABLE transaction_logs ALTER COLUMN ip_address SET NOT NULL;",
        "CREATE INDEX IF NOT EXISTS idx_trans_logs_ip ON transaction_logs(ip_address);",
        """
        INSERT INTO system_settings (key, value, description, category, data_type)
        VALUES
            ('ciam_idle_timeout_minutes', '30', 'ระยะเวลาที่อนุญาตให้ผู้ใช้ไม่มีการใช้งาน (Idle Timeout) ก่อนตัดเซสชันอัตโนมัติ (นาที)', 'central_iam', 'integer'),
            ('ciam_idle_warning_seconds', '60', 'ระยะเวลานับถอยหลังแจ้งเตือนก่อนตัดเซสชันอัตโนมัติ (วินาที)', 'central_iam', 'integer')
        ON CONFLICT (key) DO NOTHING;
        """,
    ]
    for sql in statements:
        async with engine.begin() as conn:
            await conn.execute(text("SET lock_timeout = '2s';"))
            await conn.execute(text(sql))
    print("✅ CIAM v2.15.0 schema migration completed successfully.")


if __name__ == "__main__":
    asyncio.run(run_migration())
