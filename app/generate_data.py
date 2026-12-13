"""Доводит операционные таблицы до 1000 строк. Повторный запуск ничего не дублирует.

    python -m app.generate_data
"""

import asyncio
import random
from datetime import datetime

from faker import Faker
from tortoise import Tortoise

from app.config import database_url
from app.models import (
    Counterparty,
    Department,
    Document,
    DocumentKind,
    DocumentPage,
    DocumentRole,
    Employee,
    Project,
    ProjectAssignment,
    Role,
)
from app.passwords import hash_password


async def ensure_reference(fake: Faker) -> None:
    departments = list(await Department.all())
    while len(departments) < 6:
        item = await Department.create(name=f"Отдел {fake.unique.company()[:60]}")
        departments.append(item)

    kinds = list(await DocumentKind.all())
    for name in ("Накладная", "Спецификация", "Пояснительная записка"):
        if not any(item.name == name for item in kinds):
            kinds.append(await DocumentKind.create(name=name))

    inns = set(await Counterparty.all().values_list("inn", flat=True))
    while await Counterparty.all().count() < 30:
        inn = f"{random.randint(0, 9999999999):010d}"
        if inn in inns:
            continue
        inns.add(inn)
        await Counterparty.create(name=fake.company()[:150], inn=inn)

    while await Project.all().count() < 15:
        await Project.create(
            name=f"Проект {fake.bs()[:120]}",
            department_id=random.choice(departments).id,
            started_on=datetime(2025, random.randint(1, 12), random.randint(1, 28)).date(),
        )

    employees = await Employee.all().count()
    password = hash_password("demo1234")
    reader = await Role.get(name="Читатель")
    domain_roles = list(await Role.exclude(keywords=""))
    from app.models import AppUser, UserRole

    while employees < 12:
        number = employees + 1
        user = await AppUser.create(
            login=f"emp{number:02d}",
            password_hash=password,
            full_name=fake.name(),
        )
        await UserRole.create(user=user, role=reader)
        await UserRole.create(user=user, role=random.choice(domain_roles))
        employee = await Employee.create(
            user=user,
            department_id=random.choice(departments).id,
            position=fake.job()[:100],
            phone=fake.phone_number()[:30],
        )
        project = await Project.all().order_by("id").first()
        if project is not None:
            await ProjectAssignment.create(project=project, employee=employee, duty="Участник")
        employees += 1


async def fill_documents(fake: Faker) -> None:
    have = await Document.all().count()
    if have >= 1000:
        print("документов уже", have)
        return
    projects = list(await Project.all())
    parties = list(await Counterparty.all())
    kinds = list(await DocumentKind.all())
    employees = list(await Employee.all())
    designer = await Role.get(name="Конструктор")
    accountant = await Role.get(name="Бухгалтер")
    need = 1000 - have
    for offset in range(0, need, 100):
        chunk = min(100, need - offset)
        docs = []
        for index in range(chunk):
            number = have + offset + index + 1
            moment = datetime(2026, random.randint(1, 10), random.randint(1, 28), 9, 0)
            docs.append(
                Document(
                    title=fake.sentence(nb_words=4)[:255],
                    file_name=f"gen_{number:04d}.pdf",
                    file_type="pdf",
                    status="processing",
                    project_id=random.choice(projects).id,
                    counterparty_id=random.choice(parties).id,
                    kind_id=random.choice(kinds).id,
                    uploaded_by_id=random.choice(employees).id,
                    uploaded_at=moment,
                    updated_at=moment,
                )
            )
        await Document.bulk_create(docs)
        saved = await Document.filter(
            file_name__startswith="gen_", status="processing"
        ).order_by("id")
        pages = []
        roles = []
        for doc in saved:
            pages.append(
                DocumentPage(
                    document_id=doc.id,
                    page_no=1,
                    page_kind="text",
                    method="code",
                    markdown=f"# {doc.title}\nСгенерированная страница",
                )
            )
            roles.append(
                DocumentRole(
                    document_id=doc.id,
                    role_id=random.choice((designer.id, accountant.id)),
                    source="auto",
                )
            )
        await DocumentPage.bulk_create(pages)
        await DocumentRole.bulk_create(roles)
        await Document.filter(status="processing", file_name__startswith="gen_").update(status="done")
        print("добавлено", offset + chunk)


async def main() -> None:
    fake = Faker("ru_RU")
    await Tortoise.init(db_url=database_url(), modules={"models": ["app.models"]}, use_tz=False)
    try:
        await ensure_reference(fake)
        await fill_documents(fake)
        docs = await Document.all().count()
        pages = await DocumentPage.all().count()
        print("итого документов", docs, "страниц", pages)
    finally:
        await Tortoise.close_connections()


if __name__ == "__main__":
    asyncio.run(main())
