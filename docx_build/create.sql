CREATE TABLE app_user (
    id            SERIAL PRIMARY KEY,
    login         VARCHAR(50)  NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    full_name     VARCHAR(100) NOT NULL
);

CREATE TABLE role (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(50) NOT NULL UNIQUE,
    description TEXT        NOT NULL,
    keywords    TEXT        NOT NULL DEFAULT '',
    is_admin    BOOLEAN     NOT NULL DEFAULT FALSE
);

CREATE TABLE user_role (
    user_id INT REFERENCES app_user(id) ON DELETE CASCADE,
    role_id INT REFERENCES role(id)     ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE document (
    id          SERIAL PRIMARY KEY,
    file_name   VARCHAR(255) NOT NULL,
    file_type   VARCHAR(3)   NOT NULL
                CHECK (file_type IN ('pdf', 'dwg', 'dxf')),
    status      VARCHAR(10)  NOT NULL DEFAULT 'uploaded'
                CHECK (status IN ('uploaded', 'processing', 'done', 'error')),
    uploaded_by INT          NOT NULL REFERENCES app_user(id),
    uploaded_at TIMESTAMP    NOT NULL DEFAULT now()
);

CREATE TABLE document_page (
    id          SERIAL PRIMARY KEY,
    document_id INT  NOT NULL REFERENCES document(id) ON DELETE CASCADE,
    page_no     INT  NOT NULL,
    page_kind   VARCHAR(10) NOT NULL
                CHECK (page_kind IN ('text', 'vector', 'raster')),
    method      VARCHAR(6)  NOT NULL CHECK (method IN ('code', 'neural')),
    markdown    TEXT NOT NULL,
    UNIQUE (document_id, page_no)
);

CREATE TABLE document_role (
    document_id INT REFERENCES document(id) ON DELETE CASCADE,
    role_id     INT REFERENCES role(id)     ON DELETE CASCADE,
    source      VARCHAR(6) NOT NULL CHECK (source IN ('auto', 'manual')),
    PRIMARY KEY (document_id, role_id)
);
