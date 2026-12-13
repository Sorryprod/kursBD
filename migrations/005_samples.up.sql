INSERT INTO document (
    id, title, file_name, file_type, status, project_id, counterparty_id, kind_id, uploaded_by, uploaded_at, updated_at
) VALUES
    (1, 'Вал ступенчатый', 'вал_ступенчатый.pdf', 'pdf', 'done', 1, 1, 1, 2, TIMESTAMP '2026-03-01 10:00', TIMESTAMP '2026-03-01 10:00'),
    (2, 'Счёт № 15', 'счёт_15.pdf', 'pdf', 'done', 2, 2, 2, 3, TIMESTAMP '2026-03-02 11:00', TIMESTAMP '2026-03-02 11:00');

INSERT INTO document_page (document_id, page_no, page_kind, method, markdown) VALUES
    (1, 1, 'vector', 'code', E'# Вал ступенчатый\nМасштаб 1:2, длина 240 мм'),
    (1, 2, 'raster', 'neural', E'## Скан технических требований\n1. Острые кромки притупить'),
    (2, 1, 'text', 'code', E'# Счёт № 15\n| Товар | Сумма |\n|---|---|\n| Бумага | 500 |');

INSERT INTO document_role (document_id, role_id, source) VALUES
    (1, 4, 'auto'),
    (2, 5, 'auto');

INSERT INTO document_tag (document_id, tag_id) VALUES
    (1, 1),
    (2, 2);

INSERT INTO project_assignment (project_id, employee_id, duty) VALUES
    (1, 2, 'Ведущий конструктор'),
    (2, 3, 'Проверка счетов');

SELECT setval('role_id_seq', (SELECT max(id) FROM role));
SELECT setval('app_user_id_seq', (SELECT max(id) FROM app_user));
SELECT setval('department_id_seq', (SELECT max(id) FROM department));
SELECT setval('employee_id_seq', (SELECT max(id) FROM employee));
SELECT setval('project_id_seq', (SELECT max(id) FROM project));
SELECT setval('counterparty_id_seq', (SELECT max(id) FROM counterparty));
SELECT setval('document_kind_id_seq', (SELECT max(id) FROM document_kind));
SELECT setval('tag_id_seq', (SELECT max(id) FROM tag));
SELECT setval('document_id_seq', (SELECT max(id) FROM document));
SELECT setval('document_page_id_seq', (SELECT max(id) FROM document_page));
