-- Схема БД курсовой: расшифровка PDF/DWG в Markdown с доступом по ролям.
-- Запуск: psql -d kurs -f schema.sql

DROP TABLE IF EXISTS document_role, document_page, document, user_role, role, app_user;

-- Пользователи. Пароль храним не открытым текстом, а хешем.
CREATE TABLE app_user (
    id            SERIAL PRIMARY KEY,
    login         VARCHAR(50)  NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    full_name     VARCHAR(100) NOT NULL
);

-- Роли. Админ создаёт их сам. По описанию и ключевым словам
-- нейросеть решает, какой роли подходит документ.
CREATE TABLE role (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(50) NOT NULL UNIQUE,
    description TEXT        NOT NULL,
    keywords    TEXT        NOT NULL DEFAULT '',  -- через запятую
    is_admin    BOOLEAN     NOT NULL DEFAULT FALSE
);

-- Какие роли у пользователя (M:N).
CREATE TABLE user_role (
    user_id INT REFERENCES app_user(id) ON DELETE CASCADE,
    role_id INT REFERENCES role(id)     ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

-- Загруженный файл.
CREATE TABLE document (
    id            SERIAL PRIMARY KEY,
    file_name     VARCHAR(255) NOT NULL,
    file_type     VARCHAR(3)   NOT NULL CHECK (file_type IN ('pdf', 'dwg', 'dxf')),
    status        VARCHAR(10)  NOT NULL DEFAULT 'uploaded'
                  CHECK (status IN ('uploaded', 'processing', 'done', 'error')),
    uploaded_by   INT          NOT NULL REFERENCES app_user(id),
    uploaded_at   TIMESTAMP    NOT NULL DEFAULT now()
);

-- Расшифровка каждой страницы документа и способ, которым она получена.
-- Итоговый .md = все страницы документа по порядку page_no.
CREATE TABLE document_page (
    id          SERIAL PRIMARY KEY,
    document_id INT  NOT NULL REFERENCES document(id) ON DELETE CASCADE,
    page_no     INT  NOT NULL,
    page_kind   VARCHAR(10) NOT NULL CHECK (page_kind IN ('text', 'vector', 'raster')),
    method      VARCHAR(6)  NOT NULL CHECK (method IN ('code', 'neural')),
    markdown    TEXT NOT NULL,
    UNIQUE (document_id, page_no)
);

-- Каким ролям доступен документ (M:N).
-- source = 'auto' - роль подобрала нейросеть, 'manual' - назначил админ.
CREATE TABLE document_role (
    document_id INT REFERENCES document(id) ON DELETE CASCADE,
    role_id     INT REFERENCES role(id)     ON DELETE CASCADE,
    source      VARCHAR(6) NOT NULL CHECK (source IN ('auto', 'manual')),
    PRIMARY KEY (document_id, role_id)
);


-- ===== Тестовые данные =====

INSERT INTO role (name, description, keywords, is_admin) VALUES
    ('admin',       'Администратор: создаёт роли и пользователей, видит всё', '', TRUE),
    ('Конструктор', 'Чертежи деталей и сборок',  'чертёж, деталь, сборка, масштаб, размер', FALSE),
    ('Бухгалтер',   'Счета, акты, накладные',   'счёт, акт, накладная, сумма, НДС',       FALSE);

-- Хеши-заглушки; в приложении здесь будет bcrypt от настоящего пароля.
INSERT INTO app_user (login, password_hash, full_name) VALUES
    ('admin',  'hash_admin',  'Администратор'),
    ('ivanov', 'hash_ivanov', 'Иванов И. И.'),
    ('petrova','hash_petrova','Петрова А. А.');

INSERT INTO user_role (user_id, role_id) VALUES
    (1, 1),   -- admin       -> admin
    (2, 2),   -- ivanov      -> Конструктор
    (3, 3);   -- petrova     -> Бухгалтер

INSERT INTO document (file_name, file_type, status, uploaded_by) VALUES
    ('вал_ступенчатый.pdf', 'pdf', 'done', 2),
    ('счёт_15.pdf',         'pdf', 'done', 3);

INSERT INTO document_page (document_id, page_no, page_kind, method, markdown) VALUES
    (1, 1, 'vector', 'code',   E'# Вал ступенчатый\nМасштаб 1:2, длина 240 мм'),
    (1, 2, 'raster', 'neural', E'## Скан технических требований\n1. Острые кромки притупить'),
    (2, 1, 'text',   'code',   E'# Счёт № 15\n| Товар | Сумма |\n|---|---|\n| Бумага | 500 |');

INSERT INTO document_role (document_id, role_id, source) VALUES
    (1, 2, 'auto'),
    (2, 3, 'auto');


-- ===== Главные запросы приложения =====

-- 1. Вход: найти пользователя по логину (хеш пароля сверяет приложение).
SELECT id, password_hash FROM app_user WHERE login = 'ivanov';

-- 2. Какие документы видит пользователь (ivanov, id = 2).
SELECT DISTINCT d.id, d.file_name, d.status
FROM document d
JOIN document_role dr ON dr.document_id = d.id
JOIN user_role ur     ON ur.role_id = dr.role_id
WHERE ur.user_id = 2;

-- 3. Собрать итоговый .md документа из страниц.
SELECT string_agg(markdown, E'\n\n' ORDER BY page_no) AS result_md
FROM document_page
WHERE document_id = 1;
