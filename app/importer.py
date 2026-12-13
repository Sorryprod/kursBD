import csv
import io
import re

from tortoise.transactions import in_transaction

from app.models import Counterparty


async def import_counterparties(data: bytes) -> dict:
    text = data.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(text))
    fields = reader.fieldnames or []
    if "name" not in fields or "inn" not in fields:
        raise ValueError("В CSV нужны столбцы name и inn")

    accepted: list[tuple[str, str]] = []
    rejected: list[dict] = []
    seen: set[str] = set()
    for line_no, row in enumerate(reader, start=2):
        name = (row.get("name") or "").strip()
        inn = (row.get("inn") or "").strip()
        if not name:
            rejected.append({"line": line_no, "reason": "пустое имя"})
            continue
        if re.fullmatch(r"\d{10}|\d{12}", inn) is None:
            rejected.append({"line": line_no, "inn": inn, "reason": "ИНН должен быть из 10 или 12 цифр"})
            continue
        if inn in seen:
            rejected.append({"line": line_no, "inn": inn, "reason": "ИНН повторяется в файле"})
            continue
        seen.add(inn)
        accepted.append((name, inn))

    created = 0
    async with in_transaction():
        existing = set(
            await Counterparty.filter(inn__in=[inn for _, inn in accepted]).values_list("inn", flat=True)
        ) if accepted else set()
        for name, inn in accepted:
            if inn in existing:
                rejected.append({"inn": inn, "reason": "такой ИНН уже есть в базе"})
                continue
            await Counterparty.create(name=name[:150], inn=inn)
            created += 1
    return {"created": created, "rejected": rejected}
