"""
Database Migration: Add transaction_logs.event_id and transaction_logs.severity
(with indexes idx_trans_logs_event_id and idx_trans_logs_severity).
Part of Enterprise Central IAM Integration v2.20.0 (Windows-Aligned Event ID Taxonomy).
"""

import asyncio
from sqlalchemy import text
from app.database import engine


async def run_migration():
    statements = [
        "ALTER TABLE transaction_logs ADD COLUMN IF NOT EXISTS event_id INTEGER;",
        "ALTER TABLE transaction_logs ADD COLUMN IF NOT EXISTS severity VARCHAR(20) DEFAULT 'INFO';",
        "UPDATE transaction_logs SET severity = 'INFO' WHERE severity IS NULL OR TRIM(severity) = '';",
        "ALTER TABLE transaction_logs ALTER COLUMN severity SET DEFAULT 'INFO';",
        "ALTER TABLE transaction_logs ALTER COLUMN severity SET NOT NULL;",
        "CREATE INDEX IF NOT EXISTS idx_trans_logs_event_id ON transaction_logs(event_id);",
        "CREATE INDEX IF NOT EXISTS idx_trans_logs_severity ON transaction_logs(severity);",
    ]
    for sql in statements:
        async with engine.begin() as conn:
            await conn.execute(text("SET lock_timeout = '2s';"))
            await conn.execute(text(sql))
    print("✅ CIAM v2.20.0 schema migration completed successfully.")


if __name__ == "__main__":
    asyncio.run(run_migration())
