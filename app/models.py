"""Таблицы рабочей базы.

Десять сущностей предметной области: department, employee, project,
counterparty, document_kind, document, document_page, tag, document_note,
project_assignment. Учётные записи, роли, сессии и журнал копий — служебные,
в десятку по методичке не входят.
"""

from tortoise import fields
from tortoise.models import Model


class AppUser(Model):
    id = fields.IntField(pk=True)
    login = fields.CharField(max_length=50, unique=True)
    password_hash = fields.CharField(max_length=100)
    full_name = fields.CharField(max_length=100)
    is_locked = fields.BooleanField(default=False)

    class Meta:
        table = "app_user"


class Role(Model):
    id = fields.IntField(pk=True)
    name = fields.CharField(max_length=50, unique=True)
    description = fields.TextField()
    keywords = fields.TextField(default="")
    is_admin = fields.BooleanField(default=False)
    can_upload = fields.BooleanField(default=False)
    can_edit = fields.BooleanField(default=False)
    can_delete = fields.BooleanField(default=False)
    can_report = fields.BooleanField(default=False)
    can_backup = fields.BooleanField(default=False)
    can_manage_users = fields.BooleanField(default=False)

    class Meta:
        table = "role"


class UserRole(Model):
    id = fields.IntField(pk=True)
    user = fields.ForeignKeyField("models.AppUser", related_name="user_roles", on_delete=fields.CASCADE)
    role = fields.ForeignKeyField("models.Role", related_name="user_roles", on_delete=fields.CASCADE)

    class Meta:
        table = "user_role"
        unique_together = (("user", "role"),)


class UserSession(Model):
    id = fields.IntField(pk=True)
    user = fields.ForeignKeyField("models.AppUser", related_name="sessions", on_delete=fields.CASCADE)
    token = fields.CharField(max_length=80, unique=True)
    created_at = fields.DatetimeField()
    expires_at = fields.DatetimeField()

    class Meta:
        table = "user_session"


class Department(Model):
    id = fields.IntField(pk=True)
    name = fields.CharField(max_length=100, unique=True)
    parent = fields.ForeignKeyField(
        "models.Department", related_name="children", null=True, on_delete=fields.RESTRICT
    )

    class Meta:
        table = "department"


class Employee(Model):
    id = fields.IntField(pk=True)
    user = fields.OneToOneField(
        "models.AppUser", related_name="employee", on_delete=fields.CASCADE, source_field="user_id"
    )
    department = fields.ForeignKeyField(
        "models.Department", related_name="employees", on_delete=fields.RESTRICT
    )
    position = fields.CharField(max_length=100)
    phone = fields.CharField(max_length=30, default="")

    class Meta:
        table = "employee"


class Project(Model):
    id = fields.IntField(pk=True)
    name = fields.CharField(max_length=150)
    department = fields.ForeignKeyField(
        "models.Department", related_name="projects", on_delete=fields.RESTRICT
    )
    started_on = fields.DateField()

    class Meta:
        table = "project"


class Counterparty(Model):
    id = fields.IntField(pk=True)
    name = fields.CharField(max_length=150)
    inn = fields.CharField(max_length=12, unique=True)

    class Meta:
        table = "counterparty"


class DocumentKind(Model):
    id = fields.IntField(pk=True)
    name = fields.CharField(max_length=80, unique=True)

    class Meta:
        table = "document_kind"


class Document(Model):
    id = fields.IntField(pk=True)
    title = fields.CharField(max_length=255)
    file_name = fields.CharField(max_length=255)
    file_type = fields.CharField(max_length=3)
    status = fields.CharField(max_length=10, default="uploaded")
    project = fields.ForeignKeyField(
        "models.Project", related_name="documents", null=True, on_delete=fields.RESTRICT
    )
    counterparty = fields.ForeignKeyField(
        "models.Counterparty", related_name="documents", null=True, on_delete=fields.SET_NULL
    )
    kind = fields.ForeignKeyField(
        "models.DocumentKind", related_name="documents", null=True, on_delete=fields.RESTRICT
    )
    uploaded_by = fields.ForeignKeyField(
        "models.Employee",
        related_name="documents",
        on_delete=fields.RESTRICT,
        source_field="uploaded_by",
    )
    uploaded_at = fields.DatetimeField()
    updated_at = fields.DatetimeField()

    class Meta:
        table = "document"


class DocumentPage(Model):
    id = fields.IntField(pk=True)
    document = fields.ForeignKeyField("models.Document", related_name="pages", on_delete=fields.CASCADE)
    page_no = fields.IntField()
    page_kind = fields.CharField(max_length=10)
    method = fields.CharField(max_length=6)
    markdown = fields.TextField()

    class Meta:
        table = "document_page"
        unique_together = (("document", "page_no"),)


class Tag(Model):
    id = fields.IntField(pk=True)
    name = fields.CharField(max_length=50, unique=True)

    class Meta:
        table = "tag"


class DocumentTag(Model):
    id = fields.IntField(pk=True)
    document = fields.ForeignKeyField("models.Document", related_name="document_tags", on_delete=fields.CASCADE)
    tag = fields.ForeignKeyField("models.Tag", related_name="document_tags", on_delete=fields.RESTRICT)
    assigned_at = fields.DatetimeField(auto_now_add=False)

    class Meta:
        table = "document_tag"
        unique_together = (("document", "tag"),)


class DocumentNote(Model):
    id = fields.IntField(pk=True)
    document = fields.ForeignKeyField("models.Document", related_name="notes", on_delete=fields.CASCADE)
    author = fields.ForeignKeyField("models.Employee", related_name="notes", on_delete=fields.RESTRICT)
    body = fields.TextField()
    created_at = fields.DatetimeField()

    class Meta:
        table = "document_note"


class ProjectAssignment(Model):
    id = fields.IntField(pk=True)
    project = fields.ForeignKeyField("models.Project", related_name="assignments", on_delete=fields.CASCADE)
    employee = fields.ForeignKeyField("models.Employee", related_name="assignments", on_delete=fields.CASCADE)
    duty = fields.CharField(max_length=100)

    class Meta:
        table = "project_assignment"
        unique_together = (("project", "employee"),)


class DocumentRole(Model):
    id = fields.IntField(pk=True)
    document = fields.ForeignKeyField("models.Document", related_name="document_roles", on_delete=fields.CASCADE)
    role = fields.ForeignKeyField("models.Role", related_name="document_roles", on_delete=fields.CASCADE)
    source = fields.CharField(max_length=6)

    class Meta:
        table = "document_role"
        unique_together = (("document", "role"),)


class BackupLog(Model):
    id = fields.IntField(pk=True)
    started_at = fields.DatetimeField()
    finished_at = fields.DatetimeField(null=True)
    ok = fields.BooleanField()
    file_name = fields.CharField(max_length=255, default="")
    message = fields.TextField(default="")
    created_by = fields.ForeignKeyField(
        "models.AppUser",
        related_name="backups",
        null=True,
        on_delete=fields.SET_NULL,
        source_field="created_by",
    )

    class Meta:
        table = "backup_log"
