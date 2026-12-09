-- Структура. Связующие таблицы имеют свой id: так их читает Tortoise.
-- Пара внешних ключей дополнительно UNIQUE, это и есть связь M:N.

CREATE TABLE app_user (
    id            SERIAL PRIMARY KEY,
    login         VARCHAR(50)  NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    full_name     VARCHAR(100) NOT NULL,
    is_locked     BOOLEAN      NOT NULL DEFAULT FALSE
);

CREATE TABLE role (
    id               SERIAL PRIMARY KEY,
    name             VARCHAR(50) NOT NULL UNIQUE,
    description      TEXT        NOT NULL,
    keywords         TEXT        NOT NULL DEFAULT '',
    is_admin         BOOLEAN     NOT NULL DEFAULT FALSE,
    can_upload       BOOLEAN     NOT NULL DEFAULT FALSE,
    can_edit         BOOLEAN     NOT NULL DEFAULT FALSE,
    can_delete       BOOLEAN     NOT NULL DEFAULT FALSE,
    can_report       BOOLEAN     NOT NULL DEFAULT FALSE,
    can_backup       BOOLEAN     NOT NULL DEFAULT FALSE,
    can_manage_users BOOLEAN     NOT NULL DEFAULT FALSE
);

CREATE TABLE user_role (
    id      SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    role_id INT NOT NULL REFERENCES role(id)     ON DELETE CASCADE,
    UNIQUE (user_id, role_id)
);

CREATE TABLE user_session (
    id         SERIAL PRIMARY KEY,
    user_id    INT         NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    token      VARCHAR(80) NOT NULL UNIQUE,
    created_at TIMESTAMP   NOT NULL DEFAULT now(),
    expires_at TIMESTAMP   NOT NULL
);

CREATE TABLE department (
    id        SERIAL PRIMARY KEY,
    name      VARCHAR(100) NOT NULL UNIQUE,
    parent_id INT REFERENCES department(id) ON DELETE RESTRICT
);

CREATE TABLE employee (
    id            SERIAL PRIMARY KEY,
    user_id       INT NOT NULL UNIQUE REFERENCES app_user(id) ON DELETE CASCADE,
    department_id INT NOT NULL REFERENCES department(id) ON DELETE RESTRICT,
    position      VARCHAR(100) NOT NULL,
    phone         VARCHAR(30)  NOT NULL DEFAULT ''
);

CREATE TABLE project (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(150) NOT NULL,
    department_id INT NOT NULL REFERENCES department(id) ON DELETE RESTRICT,
    started_on    DATE NOT NULL
);

CREATE TABLE counterparty (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    inn  VARCHAR(12)  NOT NULL UNIQUE,
    CONSTRAINT counterparty_inn_chk CHECK (inn ~ '^[0-9]{10}$' OR inn ~ '^[0-9]{12}$')
);

CREATE TABLE document_kind (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE document (
    id              SERIAL PRIMARY KEY,
    title           VARCHAR(255) NOT NULL,
    file_name       VARCHAR(255) NOT NULL,
    file_type       VARCHAR(3)   NOT NULL,
    status          VARCHAR(10)  NOT NULL DEFAULT 'uploaded',
    project_id      INT REFERENCES project(id) ON DELETE RESTRICT,
    counterparty_id INT REFERENCES counterparty(id) ON DELETE SET NULL,
    kind_id         INT REFERENCES document_kind(id) ON DELETE RESTRICT,
    uploaded_by     INT NOT NULL REFERENCES employee(id) ON DELETE RESTRICT,
    uploaded_at     TIMESTAMP NOT NULL,
    updated_at      TIMESTAMP NOT NULL,
    CONSTRAINT document_file_type_chk CHECK (file_type IN ('pdf', 'dwg', 'dxf')),
    CONSTRAINT document_status_chk CHECK (status IN ('uploaded', 'processing', 'done', 'error'))
);

CREATE TABLE document_page (
    id          SERIAL PRIMARY KEY,
    document_id INT  NOT NULL REFERENCES document(id) ON DELETE CASCADE,
    page_no     INT  NOT NULL,
    page_kind   VARCHAR(10) NOT NULL,
    method      VARCHAR(6)  NOT NULL,
    markdown    TEXT NOT NULL,
    CONSTRAINT document_page_no_chk CHECK (page_no > 0),
    CONSTRAINT document_page_kind_chk CHECK (page_kind IN ('text', 'vector', 'raster')),
    CONSTRAINT document_page_method_chk CHECK (method IN ('code', 'neural')),
    UNIQUE (document_id, page_no)
);

CREATE TABLE tag (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE document_tag (
    id          SERIAL PRIMARY KEY,
    document_id INT NOT NULL REFERENCES document(id) ON DELETE CASCADE,
    tag_id      INT NOT NULL REFERENCES tag(id) ON DELETE RESTRICT,
    assigned_at TIMESTAMP NOT NULL DEFAULT now(),
    UNIQUE (document_id, tag_id)
);

CREATE TABLE document_note (
    id          SERIAL PRIMARY KEY,
    document_id INT  NOT NULL REFERENCES document(id) ON DELETE CASCADE,
    author_id   INT  NOT NULL REFERENCES employee(id) ON DELETE RESTRICT,
    body        TEXT NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT document_note_body_chk CHECK (length(btrim(body)) > 0)
);

CREATE TABLE project_assignment (
    id          SERIAL PRIMARY KEY,
    project_id  INT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    employee_id INT NOT NULL REFERENCES employee(id) ON DELETE CASCADE,
    duty        VARCHAR(100) NOT NULL,
    UNIQUE (project_id, employee_id),
    CONSTRAINT project_assignment_duty_chk CHECK (length(btrim(duty)) > 0)
);

CREATE TABLE document_role (
    id          SERIAL PRIMARY KEY,
    document_id INT NOT NULL REFERENCES document(id) ON DELETE CASCADE,
    role_id     INT NOT NULL REFERENCES role(id) ON DELETE CASCADE,
    source      VARCHAR(6) NOT NULL,
    CONSTRAINT document_role_source_chk CHECK (source IN ('auto', 'manual')),
    UNIQUE (document_id, role_id)
);

CREATE TABLE backup_log (
    id          SERIAL PRIMARY KEY,
    started_at  TIMESTAMP NOT NULL,
    finished_at TIMESTAMP,
    ok          BOOLEAN NOT NULL,
    file_name   VARCHAR(255) NOT NULL DEFAULT '',
    message     TEXT NOT NULL DEFAULT '',
    created_by  INT REFERENCES app_user(id) ON DELETE SET NULL
);
