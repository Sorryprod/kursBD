from datetime import datetime, timedelta

from fastapi import Depends, HTTPException, Request

from app.models import AppUser, Employee, UserRole, UserSession

SESSION_HOURS = 12
FLAG_NAMES = (
    "is_admin",
    "can_upload",
    "can_edit",
    "can_delete",
    "can_report",
    "can_backup",
    "can_manage_users",
)


async def load_permissions(user_id: int) -> dict:
    links = await UserRole.filter(user_id=user_id).prefetch_related("role")
    flags = {name: False for name in FLAG_NAMES}
    roles = []
    for link in links:
        role = link.role
        roles.append({"id": role.id, "name": role.name, "is_admin": role.is_admin})
        if role.is_admin:
            flags = {name: True for name in FLAG_NAMES}
        else:
            for name in FLAG_NAMES:
                if name == "is_admin":
                    continue
                flags[name] = flags[name] or bool(getattr(role, name))
    if any(item["is_admin"] for item in roles):
        flags = {name: True for name in FLAG_NAMES}
    flags["roles"] = roles
    return flags


async def current_user(request: Request) -> AppUser:
    token = request.cookies.get("kurs_session")
    if not token:
        raise HTTPException(status_code=401, detail="Нужно войти")
    session = await UserSession.filter(token=token).prefetch_related("user").first()
    if session is None or session.expires_at < datetime.now():
        if session is not None:
            await session.delete()
        raise HTTPException(status_code=401, detail="Нужно войти")
    user = session.user
    if user.is_locked:
        await session.delete()
        raise HTTPException(status_code=403, detail="Учётная запись заблокирована")
    return user


async def user_and_perms(user: AppUser = Depends(current_user)) -> tuple[AppUser, dict]:
    return user, await load_permissions(user.id)


def need(flag: str):
    async def dependency(auth: tuple[AppUser, dict] = Depends(user_and_perms)) -> tuple[AppUser, dict]:
        user, perms = auth
        if not perms.get(flag):
            raise HTTPException(status_code=403, detail="Недостаточно прав")
        return user, perms

    return dependency


async def employee_of(user: AppUser) -> Employee:
    employee = await Employee.get_or_none(user_id=user.id)
    if employee is None:
        raise HTTPException(status_code=400, detail="У пользователя нет карточки сотрудника")
    return employee


def new_expiry() -> datetime:
    return datetime.now() + timedelta(hours=SESSION_HOURS)
