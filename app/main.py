"""Учебный сервер курсовой. PostgreSQL, Tortoise ORM.

Запуск из папки kurs, когда контейнер базы уже поднят:
    python -m app.migrate
    python -m app.generate_data
    python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
"""

import asyncio
import secrets
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field
from tortoise.contrib.fastapi import RegisterTortoise
from tortoise.exceptions import IntegrityError
from tortoise.expressions import Q
from tortoise.transactions import in_transaction

from app.auth import employee_of, load_permissions, need, new_expiry, user_and_perms
from app.backup import backup_loop, run_backup
from app.config import database_url
from app.importer import import_counterparties
from app.models import (
    AppUser,
    BackupLog,
    Counterparty,
    Department,
    Document,
    DocumentKind,
    DocumentNote,
    DocumentPage,
    DocumentRole,
    Employee,
    Project,
    Role,
    UserRole,
    UserSession,
)
from app.passwords import hash_password, password_ok
from app.pdf_text import extract_pages
from app.reports import REPORTS, department_count, parse_period, query_report, to_csv, to_pdf

INDEX = Path(__file__).resolve().parent / "static" / "index.html"
MAX_FILE_BYTES = 20 * 1024 * 1024
ALLOWED_EXTENSIONS = {".pdf": "pdf", ".dwg": "dwg", ".dxf": "dxf"}
SORTS = {
    "uploaded_at": "uploaded_at",
    "-uploaded_at": "-uploaded_at",
    "title": "title",
    "status": "status",
}


class LoginIn(BaseModel):
    login: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1, max_length=100)


class PasswordIn(BaseModel):
    old_password: str = Field(min_length=1, max_length=100)
    new_password: str = Field(min_length=4, max_length=100)


class RoleIn(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    description: str = Field(min_length=1)
    keywords: str = ""


class UserIn(BaseModel):
    login: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=4, max_length=100)
    full_name: str = Field(min_length=1, max_length=100)
    operation_role_id: int
    domain_role_id: int | None = None
    department_id: int
    position: str = Field(min_length=1, max_length=100)


class AssignIn(BaseModel):
    role_id: int


class LockIn(BaseModel):
    locked: bool


class PatchIn(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    project_id: int | None = None
    counterparty_id: int | None = None
    kind_id: int | None = None


class NoteIn(BaseModel):
    body: str = Field(min_length=1)


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with RegisterTortoise(
        app,
        db_url=database_url(),
        modules={"models": ["app.models"]},
        generate_schemas=False,
        use_tz=False,
    ):
        task = asyncio.create_task(backup_loop())
        try:
            yield
        finally:
            task.cancel()


app = FastAPI(title="Курсовая: документы", lifespan=lifespan)


@app.exception_handler(IntegrityError)
async def integrity_handler(_request: Request, _exc: IntegrityError) -> JSONResponse:
    return JSONResponse(
        status_code=400,
        content={"detail": "База отклонила запись: такое значение уже есть или ссылка неверна"},
    )


def me_dict(user: AppUser, perms: dict) -> dict:
    return {
        "id": user.id,
        "login": user.login,
        "full_name": user.full_name,
        "is_admin": perms["is_admin"],
        "permissions": {key: perms[key] for key in perms if key != "roles"},
        "roles": perms["roles"],
    }


async def document_dict(doc: Document, with_markdown: bool) -> dict:
    await doc.fetch_related(
        "uploaded_by__user", "document_roles__role", "project", "kind", "counterparty"
    )
    payload = {
        "id": doc.id,
        "title": doc.title,
        "file_name": doc.file_name,
        "file_type": doc.file_type,
        "status": doc.status,
        "uploaded_at": doc.uploaded_at.isoformat(sep=" ", timespec="minutes"),
        "uploaded_by": doc.uploaded_by.user.full_name,
        "project": None if doc.project_id is None else doc.project.name,
        "kind": None if doc.kind_id is None else doc.kind.name,
        "counterparty": None if doc.counterparty_id is None else doc.counterparty.name,
        "roles": [
            {"id": link.role_id, "name": link.role.name, "source": link.source}
            for link in doc.document_roles
        ],
    }
    if with_markdown:
        from tortoise import Tortoise

        conn = Tortoise.get_connection("default")
        rows = await conn.execute_query_dict(
            "SELECT fn_document_markdown($1) AS markdown", [doc.id]
        )
        notes = await DocumentNote.filter(document_id=doc.id).prefetch_related("author__user").order_by("id")
        payload["markdown"] = rows[0]["markdown"]
        payload["notes"] = [
            {"id": note.id, "body": note.body, "author": note.author.user.full_name}
            for note in notes
        ]
    return payload


async def visible_ids(user: AppUser, perms: dict, q: str, status: str, kind_id: int | None) -> list[int]:
    qs = Document.all()
    if q:
        qs = qs.filter(Q(title__icontains=q) | Q(file_name__icontains=q))
    if status:
        qs = qs.filter(status=status)
    if kind_id:
        qs = qs.filter(kind_id=kind_id)
    if not perms["is_admin"]:
        qs = qs.filter(
            Q(document_roles__role__user_roles__user_id=user.id) | Q(uploaded_by__user_id=user.id)
        )
    return list(await qs.distinct().values_list("id", flat=True))


async def get_visible(user: AppUser, perms: dict, document_id: int) -> Document:
    ids = await visible_ids(user, perms, "", "", None)
    doc = await Document.get_or_none(id=document_id)
    if doc is None or doc.id not in ids:
        raise HTTPException(status_code=404, detail="Документ не найден")
    return doc


async def assign_by_keywords(doc: Document, pages: list[dict]) -> None:
    from tortoise import Tortoise

    text = "\n".join(page["markdown"] for page in pages if page["page_kind"] == "text")
    conn = Tortoise.get_connection("default")
    rows = await conn.execute_query_dict("SELECT role_id FROM fn_role_ids_for_text($1)", [text])
    for row in rows:
        exists = await DocumentRole.filter(document_id=doc.id, role_id=row["role_id"]).exists()
        if not exists:
            await DocumentRole.create(document=doc, role_id=row["role_id"], source="auto")


@app.get("/")
async def index() -> FileResponse:
    return FileResponse(INDEX)


@app.post("/api/login")
async def login(body: LoginIn) -> JSONResponse:
    user = await AppUser.get_or_none(login=body.login.strip())
    if user is None or not password_ok(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Неверный логин или пароль")
    if user.is_locked:
        raise HTTPException(status_code=403, detail="Учётная запись заблокирована")
    token = secrets.token_urlsafe(32)
    now = datetime.now()
    await UserSession.create(user=user, token=token, created_at=now, expires_at=new_expiry())
    response = JSONResponse(me_dict(user, await load_permissions(user.id)))
    response.set_cookie("kurs_session", token, httponly=True, samesite="lax", max_age=12 * 3600)
    return response


@app.post("/api/logout")
async def logout(request: Request) -> JSONResponse:
    token = request.cookies.get("kurs_session")
    if token:
        await UserSession.filter(token=token).delete()
    response = JSONResponse({"ok": True})
    response.delete_cookie("kurs_session")
    return response


@app.get("/api/me")
async def me(auth: tuple[AppUser, dict] = Depends(user_and_perms)) -> dict:
    return me_dict(*auth)


@app.post("/api/password")
async def change_password(body: PasswordIn, auth: tuple[AppUser, dict] = Depends(user_and_perms)) -> dict:
    user, _perms = auth
    if not password_ok(body.old_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Старый пароль не подошёл")
    user.password_hash = hash_password(body.new_password)
    await user.save()
    return {"ok": True}


@app.get("/api/lookups")
async def lookups(auth: tuple[AppUser, dict] = Depends(user_and_perms)) -> dict:
    del auth
    return {
        "departments": [{"id": item.id, "name": item.name} for item in await Department.all().order_by("name")],
        "projects": [{"id": item.id, "name": item.name} for item in await Project.all().order_by("name")],
        "kinds": [{"id": item.id, "name": item.name} for item in await DocumentKind.all().order_by("name")],
        "counterparties": [{"id": item.id, "name": item.name} for item in await Counterparty.all().order_by("name")],
        "roles": [
            {
                "id": item.id,
                "name": item.name,
                "keywords": item.keywords,
                "is_admin": item.is_admin,
                "can_upload": item.can_upload,
            }
            for item in await Role.all().order_by("id")
        ],
    }


@app.get("/api/documents")
async def list_documents(
    q: str = "",
    status: str = "",
    kind_id: int | None = None,
    sort: str = "-uploaded_at",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    auth: tuple[AppUser, dict] = Depends(user_and_perms),
) -> dict:
    user, perms = auth
    order = SORTS.get(sort, "-uploaded_at")
    ids = await visible_ids(user, perms, q.strip(), status.strip(), kind_id)
    total = len(ids)
    if not ids:
        return {"items": [], "page": page, "page_size": page_size, "total": 0}
    rows = (
        await Document.filter(id__in=ids)
        .order_by(order)
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return {
        "items": [await document_dict(doc, with_markdown=False) for doc in rows],
        "page": page,
        "page_size": page_size,
        "total": total,
    }


@app.get("/api/documents/{document_id}")
async def read_document(document_id: int, auth: tuple[AppUser, dict] = Depends(user_and_perms)) -> dict:
    user, perms = auth
    return await document_dict(await get_visible(user, perms, document_id), with_markdown=True)


@app.get("/api/documents/{document_id}/markdown")
async def download_markdown(document_id: int, auth: tuple[AppUser, dict] = Depends(user_and_perms)) -> Response:
    user, perms = auth
    doc = await get_visible(user, perms, document_id)
    payload = await document_dict(doc, with_markdown=True)
    filename = quote(Path(doc.file_name).stem + ".md")
    return Response(
        content=payload["markdown"],
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{filename}"},
    )


@app.post("/api/documents")
async def upload_document(
    file: UploadFile = File(),
    project_id: int | None = Form(default=None),
    counterparty_id: int | None = Form(default=None),
    kind_id: int | None = Form(default=None),
    auth: tuple[AppUser, dict] = Depends(need("can_upload")),
) -> dict:
    user, _perms = auth
    name = Path(file.filename or "").name
    ext = Path(name).suffix.lower()
    file_type = ALLOWED_EXTENSIONS.get(ext)
    if not file_type:
        raise HTTPException(status_code=400, detail="Нужен файл PDF, DWG или DXF")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Пустой файл")
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(status_code=400, detail="Файл больше 20 МБ")
    employee = await employee_of(user)
    now = datetime.now()
    doc = await Document.create(
        title=Path(name).stem[:255],
        file_name=name,
        file_type=file_type,
        status="processing",
        project_id=project_id,
        counterparty_id=counterparty_id,
        kind_id=kind_id,
        uploaded_by=employee,
        uploaded_at=now,
        updated_at=now,
    )
    try:
        pages = await asyncio.to_thread(extract_pages, data, name)
        async with in_transaction():
            for page_row in pages:
                await DocumentPage.create(document=doc, **page_row)
            await assign_by_keywords(doc, pages)
            doc.status = "done"
            await doc.save()
    except Exception as exc:
        doc.status = "error"
        await doc.save()
        raise HTTPException(status_code=400, detail=str(exc) or "Не удалось разобрать файл") from exc
    return await document_dict(doc, with_markdown=True)


@app.patch("/api/documents/{document_id}")
async def patch_document(
    document_id: int,
    body: PatchIn,
    auth: tuple[AppUser, dict] = Depends(need("can_edit")),
) -> dict:
    user, perms = auth
    doc = await get_visible(user, perms, document_id)
    if body.project_id is not None and await Project.get_or_none(id=body.project_id) is None:
        raise HTTPException(status_code=404, detail="Проект не найден")
    if body.counterparty_id is not None and await Counterparty.get_or_none(id=body.counterparty_id) is None:
        raise HTTPException(status_code=404, detail="Контрагент не найден")
    if body.kind_id is not None and await DocumentKind.get_or_none(id=body.kind_id) is None:
        raise HTTPException(status_code=404, detail="Вид документа не найден")
    doc.title = body.title.strip()
    doc.project_id = body.project_id
    doc.counterparty_id = body.counterparty_id
    doc.kind_id = body.kind_id
    await doc.save()
    return await document_dict(doc, with_markdown=False)


@app.delete("/api/documents/{document_id}")
async def delete_document(
    document_id: int, auth: tuple[AppUser, dict] = Depends(need("can_delete"))
) -> dict:
    user, perms = auth
    doc = await get_visible(user, perms, document_id)
    await doc.delete()
    return {"ok": True}


@app.post("/api/documents/{document_id}/notes")
async def add_note(
    document_id: int,
    body: NoteIn,
    auth: tuple[AppUser, dict] = Depends(need("can_edit")),
) -> dict:
    user, perms = auth
    doc = await get_visible(user, perms, document_id)
    employee = await employee_of(user)
    await DocumentNote.create(
        document=doc, author=employee, body=body.body.strip(), created_at=datetime.now()
    )
    return await document_dict(doc, with_markdown=True)


@app.get("/api/reports/{code}")
async def download_report(
    code: str,
    date_from: str,
    date_to: str,
    file_format: str = "csv",
    department_id: int | None = None,
    kind_id: int | None = None,
    min_count: int = Query(default=1, ge=1),
    auth: tuple[AppUser, dict] = Depends(need("can_report")),
) -> Response:
    user, _perms = auth
    if code not in REPORTS:
        raise HTTPException(status_code=404, detail="Нет такого отчёта")
    start, end = parse_period(date_from, date_to)
    header, rows = await query_report(code, start, end, department_id, kind_id, min_count)
    params = f"{start.isoformat()} — {end.isoformat()}, порог {min_count}"
    title = REPORTS[code]
    if file_format == "pdf":
        content = to_pdf(title, params, user.full_name, header, rows)
        media = "application/pdf"
        ext = "pdf"
    elif file_format == "csv":
        content = to_csv(title, params, user.full_name, header, rows)
        media = "text/csv; charset=utf-8"
        ext = "csv"
    else:
        raise HTTPException(status_code=400, detail="Формат: csv или pdf")
    filename = quote(f"{code}.{ext}")
    return Response(
        content=content,
        media_type=media,
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{filename}"},
    )


@app.get("/api/department-count")
async def report_department_count(
    department_id: int,
    date_from: str,
    date_to: str,
    auth: tuple[AppUser, dict] = Depends(need("can_report")),
) -> dict:
    del auth
    start, end = parse_period(date_from, date_to)
    if await Department.get_or_none(id=department_id) is None:
        raise HTTPException(status_code=404, detail="Подразделение не найдено")
    return {"documents": await department_count(department_id, start, end)}


@app.post("/api/import/counterparties")
async def import_csv(
    file: UploadFile = File(),
    auth: tuple[AppUser, dict] = Depends(need("can_edit")),
) -> dict:
    del auth
    try:
        return await import_counterparties(await file.read())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/backup")
async def backup_now(auth: tuple[AppUser, dict] = Depends(need("can_backup"))) -> dict:
    user, _perms = auth
    log = await run_backup(user.id)
    return {"ok": log.ok, "file_name": log.file_name, "message": log.message}


@app.get("/api/backups")
async def backup_list(auth: tuple[AppUser, dict] = Depends(need("can_backup"))) -> list[dict]:
    del auth
    rows = await BackupLog.all().order_by("-id").limit(20)
    return [
        {
            "id": row.id,
            "ok": row.ok,
            "file_name": row.file_name,
            "message": row.message,
            "started_at": row.started_at.isoformat(sep=" ", timespec="minutes"),
        }
        for row in rows
    ]


@app.get("/api/users")
async def list_users(auth: tuple[AppUser, dict] = Depends(need("can_manage_users"))) -> list[dict]:
    del auth
    users = await AppUser.all().order_by("id")
    return [
        {"id": item.id, "login": item.login, "full_name": item.full_name, "is_locked": item.is_locked}
        for item in users
    ]


@app.post("/api/users")
async def create_user(body: UserIn, auth: tuple[AppUser, dict] = Depends(need("can_manage_users"))) -> dict:
    del auth
    if await AppUser.get_or_none(login=body.login.strip()):
        raise HTTPException(status_code=400, detail="Такой логин уже есть")
    operation = await Role.get_or_none(id=body.operation_role_id)
    if operation is None or operation.keywords:
        raise HTTPException(status_code=400, detail="Нужна роль полномочий: admin, Сотрудник или Читатель")
    domain = None
    if body.domain_role_id is not None:
        domain = await Role.get_or_none(id=body.domain_role_id)
        if domain is None or not domain.keywords:
            raise HTTPException(status_code=400, detail="Предметная роль не найдена")
    if await Department.get_or_none(id=body.department_id) is None:
        raise HTTPException(status_code=404, detail="Подразделение не найдено")
    created = await AppUser.create(
        login=body.login.strip(),
        password_hash=hash_password(body.password),
        full_name=body.full_name.strip(),
    )
    await UserRole.create(user=created, role=operation)
    if domain is not None:
        await UserRole.create(user=created, role=domain)
    await Employee.create(
        user=created,
        department_id=body.department_id,
        position=body.position.strip(),
        phone="",
    )
    return {"id": created.id, "login": created.login}


@app.post("/api/users/{user_id}/lock")
async def lock_user(
    user_id: int,
    body: LockIn,
    auth: tuple[AppUser, dict] = Depends(need("can_manage_users")),
) -> dict:
    actor, _perms = auth
    target = await AppUser.get_or_none(id=user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="Пользователь не найден")
    if target.id == actor.id and body.locked:
        raise HTTPException(status_code=400, detail="Нельзя заблокировать свою учётную запись")
    target.is_locked = body.locked
    await target.save()
    if body.locked:
        await UserSession.filter(user_id=target.id).delete()
    return {"id": target.id, "is_locked": target.is_locked}


@app.post("/api/roles")
async def create_role(body: RoleIn, auth: tuple[AppUser, dict] = Depends(need("can_manage_users"))) -> dict:
    del auth
    name = body.name.strip()
    if await Role.get_or_none(name=name):
        raise HTTPException(status_code=400, detail="Такая роль уже есть")
    role = await Role.create(name=name, description=body.description.strip(), keywords=body.keywords.strip())
    return {"id": role.id, "name": role.name}


@app.post("/api/documents/{document_id}/roles")
async def assign_role(
    document_id: int,
    body: AssignIn,
    auth: tuple[AppUser, dict] = Depends(need("can_manage_users")),
) -> dict:
    user, perms = auth
    doc = await get_visible(user, perms, document_id)
    role = await Role.get_or_none(id=body.role_id)
    if role is None:
        raise HTTPException(status_code=404, detail="Роль не найдена")
    if role.is_admin or not role.keywords:
        raise HTTPException(status_code=400, detail="На документ назначается предметная роль")
    if await DocumentRole.filter(document_id=doc.id, role_id=role.id).exists():
        raise HTTPException(status_code=400, detail="Эта роль уже назначена")
    await DocumentRole.create(document=doc, role=role, source="manual")
    return await document_dict(doc, with_markdown=False)
