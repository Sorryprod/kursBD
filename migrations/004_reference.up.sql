INSERT INTO role (id, name, description, keywords, is_admin, can_upload, can_edit, can_delete, can_report, can_backup, can_manage_users) VALUES
    (1, 'admin', 'Полные права, видит все документы', '', TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE),
    (2, 'Сотрудник', 'Загружает и правит документы, строит отчёты', '', FALSE, TRUE, TRUE, FALSE, TRUE, FALSE, FALSE),
    (3, 'Читатель', 'Только просмотр документов своих предметных ролей', '', FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE),
    (4, 'Конструктор', 'Чертежи деталей и сборок', 'чертёж, деталь, сборка, масштаб, размер', FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE),
    (5, 'Бухгалтер', 'Счета, акты, накладные', 'счёт, акт, накладная, сумма, НДС', FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE);

INSERT INTO app_user (id, login, password_hash, full_name) VALUES
    (1, 'admin', '$2b$12$4JRlG7beZCTntdsjnPfBSu2ytqLImKVWk7.v9eLxBp7is6WvtXQrm', 'Администратор'),
    (2, 'ivanov', '$2b$12$tAMeqYgP.rc511AaQLWX1erbIxP7IMV1saRDdPSB7kouX4Cf60Mou', 'Иванов И. И.'),
    (3, 'petrova', '$2b$12$ap14dY1PhuZPukPiudpNou5Z6z/xQU3vnQusO/sYsPY90aUccZ0lO', 'Петрова А. А.'),
    (4, 'sidorov', '$2b$12$Ync.xQNevPC5j/mSFT1zBe4/Fq9JtEgcz6aGAf42ZtVLZKf4XJprm', 'Сидоров С. С.');

INSERT INTO user_role (user_id, role_id) VALUES
    (1, 1),
    (2, 2), (2, 4),
    (3, 2), (3, 5),
    (4, 3), (4, 4);

INSERT INTO department (id, name) VALUES
    (1, 'Конструкторский отдел'),
    (2, 'Бухгалтерия');

INSERT INTO employee (id, user_id, department_id, position, phone) VALUES
    (1, 1, 1, 'Администратор системы', ''),
    (2, 2, 1, 'Инженер-конструктор', ''),
    (3, 3, 2, 'Бухгалтер', ''),
    (4, 4, 1, 'Нормоконтролёр', '');

INSERT INTO project (id, name, department_id, started_on) VALUES
    (1, 'Ступенчатый вал', 1, DATE '2026-01-15'),
    (2, 'Счета поставщикам', 2, DATE '2026-02-01');

INSERT INTO counterparty (id, name, inn) VALUES
    (1, 'ООО Металл', '7707083893'),
    (2, 'ООО Канцтовары', '770708389312');

INSERT INTO document_kind (id, name) VALUES
    (1, 'Чертёж'),
    (2, 'Счёт'),
    (3, 'Акт');

INSERT INTO tag (id, name) VALUES
    (1, 'вал'),
    (2, 'оплата');
