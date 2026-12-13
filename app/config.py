import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")


def env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Не задана переменная окружения {name}. Скопируйте .env.example в .env")
    return value


def database_url() -> str:
    return (
        f"asyncpg://{env('DB_USER')}:{env('DB_PASSWORD')}"
        f"@{env('DB_HOST')}:{env('DB_PORT')}/{env('DB_NAME')}"
    )


def migrate_dsn() -> dict:
    return {
        "host": env("DB_HOST"),
        "port": int(env("DB_PORT")),
        "user": env("MIGRATE_USER"),
        "password": env("MIGRATE_PASSWORD"),
        "database": env("DB_NAME"),
    }
