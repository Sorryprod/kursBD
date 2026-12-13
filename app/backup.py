import io
import os
import subprocess
from datetime import datetime, timedelta
from pathlib import Path

import paramiko

from app.config import ROOT, env
from app.models import BackupLog

BACKUP_DIR = ROOT / "backups"
KEEP_DAYS = 7


def _dump(user: str, password: str) -> bytes:
    container = os.environ.get("DOCKER_DB_CONTAINER", "").strip()
    database = env("DB_NAME")
    if container:
        return subprocess.check_output(
            [
                "docker", "exec", "-e", f"PGPASSWORD={password}", container,
                "pg_dump", "-U", user, "-d", database, "--no-owner", "--no-acl",
            ],
            stderr=subprocess.STDOUT,
        )
    return subprocess.check_output(
        [
            "pg_dump", "-h", env("DB_HOST"), "-p", env("DB_PORT"),
            "-U", user, "-d", database, "--no-owner", "--no-acl",
        ],
        env={**os.environ, "PGPASSWORD": password},
        stderr=subprocess.STDOUT,
    )


def dump_database() -> bytes:
    errors: list[str] = []
    for user_name, password_name in (("DB_USER", "DB_PASSWORD"), ("MIGRATE_USER", "MIGRATE_PASSWORD")):
        try:
            return _dump(env(user_name), env(password_name))
        except subprocess.CalledProcessError as exc:
            errors.append(exc.output.decode("utf-8", "replace")[-400:])
        except FileNotFoundError as exc:
            errors.append(str(exc))
    raise RuntimeError("pg_dump не выполнен. " + " | ".join(errors))


def send_sftp(filename: str, data: bytes) -> None:
    transport = paramiko.Transport((env("BACKUP_SFTP_HOST"), int(env("BACKUP_SFTP_PORT"))))
    transport.connect(username=env("BACKUP_SFTP_USER"), password=env("BACKUP_SFTP_PASSWORD"))
    client = paramiko.SFTPClient.from_transport(transport)
    if client is None:
        transport.close()
        raise RuntimeError("SFTP не открылся")
    try:
        remote = f"upload/{filename}"
        client.putfo(io.BytesIO(data), remote)
        _rotate_remote(client)
    finally:
        client.close()
        transport.close()


def _rotate_remote(client: paramiko.SFTPClient) -> None:
    limit = datetime.now() - timedelta(days=KEEP_DAYS)
    for name in client.listdir("upload"):
        if not name.startswith("kurs_") or not name.endswith(".sql"):
            continue
        stamp = _stamp(name)
        if stamp is not None and stamp < limit:
            client.remove(f"upload/{name}")


def _stamp(filename: str) -> datetime | None:
    # kurs_20261108_180501.sql
    try:
        return datetime.strptime(filename[5:20], "%Y%m%d_%H%M%S")
    except ValueError:
        return None


def rotate_local() -> None:
    if not BACKUP_DIR.exists():
        return
    limit = datetime.now() - timedelta(days=KEEP_DAYS)
    for path in BACKUP_DIR.glob("kurs_*.sql"):
        stamp = _stamp(path.name)
        if stamp is not None and stamp < limit:
            path.unlink()


async def run_backup(user_id: int | None) -> BackupLog:
    started = datetime.now()
    filename = started.strftime("kurs_%Y%m%d_%H%M%S.sql")
    log = await BackupLog.create(
        started_at=started,
        ok=False,
        file_name=filename,
        message="",
        created_by_id=user_id,
    )
    try:
        data = dump_database()
        BACKUP_DIR.mkdir(exist_ok=True)
        (BACKUP_DIR / filename).write_bytes(data)
        rotate_local()
        send_sftp(filename, data)
        log.ok = True
        log.message = "Копия сохранена локально и передана по SFTP"
    except Exception as exc:
        log.ok = False
        log.message = str(exc)[:500]
    log.finished_at = datetime.now()
    await log.save()
    return log


async def backup_loop() -> None:
    import asyncio

    minutes = int(os.environ.get("BACKUP_INTERVAL_MINUTES", "1440") or "1440")
    if minutes <= 0:
        return
    while True:
        await asyncio.sleep(minutes * 60)
        await run_backup(None)
