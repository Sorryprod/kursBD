"""Прогон migrations/*.up.sql и откат последнего шага.

Запуск из папки kurs:
    python -m app.migrate
    python -m app.migrate down
"""

import asyncio
import re
from pathlib import Path

import asyncpg

from app.config import ROOT, env, migrate_dsn

DIR = ROOT / "migrations"
STEPS = [
    "001_tables",
    "002_indexes",
    "003_routines",
    "004_reference",
    "005_samples",
]


def statements(sql: str) -> list[str]:
    parts: list[str] = []
    buf: list[str] = []
    i = 0
    marker = None
    while i < len(sql):
        if marker:
            if sql.startswith(marker, i):
                buf.append(marker)
                i += len(marker)
                marker = None
            else:
                buf.append(sql[i])
                i += 1
            continue
        matched = re.match(r"\$[A-Za-z0-9_]*\$", sql[i:])
        if sql[i] == "$" and matched:
            marker = matched.group(0)
            buf.append(marker)
            i += len(marker)
            continue
        if sql[i] == ";":
            text = "".join(buf).strip()
            if text:
                parts.append(text)
            buf = []
            i += 1
            continue
        buf.append(sql[i])
        i += 1
    tail = "".join(buf).strip()
    if tail:
        parts.append(tail)
    return parts


async def apply_file(conn: asyncpg.Connection, path: Path) -> None:
    for statement in statements(path.read_text(encoding="utf-8")):
        await conn.execute(statement)


async def grant_app(conn: asyncpg.Connection) -> None:
    password = env("DB_PASSWORD").replace("'", "''")
    await conn.execute(
        """
        DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kurs_app') THEN
                CREATE ROLE kurs_app LOGIN;
            END IF;
        END $$;
        """
    )
    await conn.execute(f"ALTER ROLE kurs_app PASSWORD '{password}'")
    await conn.execute("GRANT CONNECT ON DATABASE kurs TO kurs_app")
    await conn.execute("GRANT USAGE ON SCHEMA public TO kurs_app")
    await conn.execute(
        "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kurs_app"
    )
    await conn.execute("GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kurs_app")
    await conn.execute("GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO kurs_app")
    await conn.execute("REVOKE INSERT, UPDATE, DELETE ON schema_migration FROM kurs_app")
    await conn.execute("GRANT SELECT ON schema_migration TO kurs_app")


async def applied(conn: asyncpg.Connection) -> list[str]:
    await conn.execute(
        """
        CREATE TABLE IF NOT EXISTS schema_migration (
            version VARCHAR(40) PRIMARY KEY,
            applied_at TIMESTAMP NOT NULL DEFAULT now()
        )
        """
    )
    rows = await conn.fetch("SELECT version FROM schema_migration ORDER BY version")
    return [row["version"] for row in rows]


async def migrate_up() -> None:
    conn = await asyncpg.connect(**migrate_dsn())
    try:
        done = set(await applied(conn))
        for step in STEPS:
            if step in done:
                continue
            await apply_file(conn, DIR / f"{step}.up.sql")
            await conn.execute("INSERT INTO schema_migration (version) VALUES ($1)", step)
            print("применено", step)
        await grant_app(conn)
        print("права kurs_app выданы")
    finally:
        await conn.close()


async def migrate_down() -> None:
    conn = await asyncpg.connect(**migrate_dsn())
    try:
        done = await applied(conn)
        if not done:
            print("откатывать нечего")
            return
        step = done[-1]
        await apply_file(conn, DIR / f"{step}.down.sql")
        await conn.execute("DELETE FROM schema_migration WHERE version = $1", step)
        print("отменено", step)
        await grant_app(conn)
    finally:
        await conn.close()


def main() -> None:
    import sys

    if len(sys.argv) > 1 and sys.argv[1] == "down":
        asyncio.run(migrate_down())
    else:
        asyncio.run(migrate_up())


if __name__ == "__main__":
    main()
