const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  Footer, AlignmentType, HeadingLevel, BorderStyle, WidthType, VerticalAlign,
  PageNumber, SectionType, TableOfContents, ExternalHyperlink,
} = require("docx");

const APPENDIX_SQL = require("./appendix_sql.js");
const IMG = path.join(__dirname, "img");
const OUT = path.join(__dirname, "..", "Курсовая.docx");
const PAGE_W = 11906;
const PAGE_H = 16838;
const MARGIN = { top: 1134, right: 850, bottom: 1134, left: 1701, header: 708, footer: 708 };
const CONTENT = PAGE_W - MARGIN.left - MARGIN.right;
// Таблицы описаны в старой ширине 10205 твипов (2 см слева, 1 см справа),
// поэтому каждую строку ширин пересчитываю под новые поля.
function fitWidth(widths) {
  const total = widths.reduce((a, b) => a + b, 0);
  return widths.map((w) => Math.round((w * CONTENT) / total));
}

const thin = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const borders = { top: thin, bottom: thin, left: thin, right: thin };
const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };

function run(text, extra = {}) {
  return new TextRun({
    text,
    font: extra.font || "Times New Roman",
    size: extra.size || 28,
    bold: !!extra.bold,
    italics: !!extra.italics,
    underline: extra.underline ? {} : undefined,
  });
}

function p(text) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 360, lineRule: "auto", before: 0, after: 0 },
    indent: { firstLine: 709 },
    children: [run(text)],
  });
}

function center(text, extra = {}) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: 360, lineRule: "auto", before: extra.before || 0, after: extra.after || 0 },
    children: [run(text, extra)],
  });
}

function right(text, extra = {}) {
  return new Paragraph({
    alignment: AlignmentType.RIGHT,
    spacing: { line: 360, lineRule: "auto", before: extra.before || 0, after: extra.after || 0 },
    children: [run(text, extra)],
  });
}

function h1(text, pageBreak = true) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    pageBreakBefore: pageBreak,
    alignment: AlignmentType.CENTER,
    spacing: { line: 360, before: 0, after: 240 },
    children: [run(text, { bold: true })],
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    alignment: AlignmentType.LEFT,
    spacing: { line: 360, before: 280, after: 120 },
    keepNext: true,
    children: [run(text, { bold: true })],
  });
}

function h3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    alignment: AlignmentType.LEFT,
    spacing: { line: 360, before: 200, after: 80 },
    keepNext: true,
    children: [run(text, { bold: true })],
  });
}

function code(lines) {
  // Строки одного оператора держатся вместе: заголовок CREATE TABLE не остаётся один внизу листа.
  return lines.map((line, index) => new Paragraph({
    spacing: {
      line: 276,
      before: index === 0 ? 120 : 0,
      after: index === lines.length - 1 ? 120 : 0,
    },
    keepNext: !/;\s*$/.test(line),
    indent: { left: 420, firstLine: 0 },
    children: [run(line.length ? line : " ", { font: "Consolas", size: 20 })],
  }));
}

function caption(text) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: 360, before: 80, after: 200 },
    children: [run(text)],
  });
}

// Название таблицы по ГОСТ ставится над таблицей, слева и без отступа.
function tableCaption(text) {
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    keepNext: true,
    spacing: { line: 360, before: 200, after: 80 },
    children: [run(text)],
  });
}

// После таблицы по ГОСТ оставляю пустую строку, иначе текст прилипает к рамке.
function tableGap() {
  return new Paragraph({
    spacing: { line: 240, before: 0, after: 0 },
    children: [run(" ")],
  });
}

function pngSize(file) {
  const buf = fs.readFileSync(file);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

function figure(file, text) {
  const size = pngSize(file);
  const maxW = 600;
  const maxH = 700;
  const scale = Math.min(maxW / size.w, maxH / size.h);
  const width = Math.round(size.w * scale);
  const height = Math.round(size.h * scale);
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 160, after: 60 },
      keepNext: true,
      children: [new ImageRun({
        type: "png",
        data: fs.readFileSync(file),
        transformation: { width, height },
        altText: { name: text, description: text, title: text },
      })],
    }),
    caption(text),
  ];
}

function cell(text, width, header) {
  return new TableCell({
    borders,
    width: { size: width, type: WidthType.DXA },
    margins: { top: 40, bottom: 40, left: 50, right: 50 },
    verticalAlign: VerticalAlign.CENTER,
    children: [new Paragraph({
      spacing: { line: 240 },
      children: [run(text, { size: 20, bold: !!header })],
    })],
  });
}

function spanCell(text, width) {
  return new TableCell({
    borders,
    columnSpan: 5,
    width: { size: width, type: WidthType.DXA },
    margins: { top: 40, bottom: 40, left: 50, right: 50 },
    children: [new Paragraph({
      spacing: { line: 240 },
      // Название группы не остаётся внизу страницы без своих столбцов.
      keepNext: true,
      children: [run(text, { size: 20, bold: true })],
    })],
  });
}

function makeTable(widths, rows) {
  return new Table({
    width: { size: CONTENT, type: WidthType.DXA },
    columnWidths: widths,
    rows: rows.map((row) => new TableRow({
      tableHeader: !!row.header,
      cantSplit: true,
      children: row.cells,
    })),
  });
}

const COL = fitWidth([1700, 2100, 900, 2700, 2805]);

const SCHEMA = [
  ["app_user (служебная)", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ учётной записи"],
    ["login", "VARCHAR(50)", "нет", "UNIQUE", "Логин для входа"],
    ["password_hash", "VARCHAR(100)", "нет", "—", "Хеш bcrypt, не сам пароль"],
    ["full_name", "VARCHAR(100)", "нет", "—", "ФИО, как его видит страница"],
    ["is_locked", "BOOLEAN", "нет", "DEFAULT FALSE", "Блокировка входа"],
  ]],
  ["role (служебная)", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ роли"],
    ["name", "VARCHAR(50)", "нет", "UNIQUE", "Имя роли"],
    ["description", "TEXT", "нет", "—", "Зачем роль нужна"],
    ["keywords", "TEXT", "нет", "DEFAULT ''", "Слова через запятую. Пусто у роли полномочий"],
    ["is_admin", "BOOLEAN", "нет", "DEFAULT FALSE", "Видит все документы и все флаги"],
    ["can_upload", "BOOLEAN", "нет", "DEFAULT FALSE", "Загрузка PDF"],
    ["can_edit", "BOOLEAN", "нет", "DEFAULT FALSE", "Правка и импорт CSV"],
    ["can_delete", "BOOLEAN", "нет", "DEFAULT FALSE", "Удаление документа"],
    ["can_report", "BOOLEAN", "нет", "DEFAULT FALSE", "Отчёты"],
    ["can_backup", "BOOLEAN", "нет", "DEFAULT FALSE", "Копия и журнал копий"],
    ["can_manage_users", "BOOLEAN", "нет", "DEFAULT FALSE", "Пользователи, роли, ручное назначение"],
  ]],
  ["user_role (служебная)", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Свой ключ, так читает Tortoise"],
    ["user_id", "INT", "нет", "FK, UNIQUE вместе с role_id", "Учётная запись"],
    ["role_id", "INT", "нет", "FK, та же пара UNIQUE", "Роль. Одна пара не повторяется"],
  ]],
  ["user_session (служебная)", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ сессии"],
    ["user_id", "INT", "нет", "FK", "Чья сессия"],
    ["token", "VARCHAR(80)", "нет", "UNIQUE", "Значение cookie kurs_session"],
    ["created_at", "TIMESTAMP", "нет", "DEFAULT now()", "Когда вошли"],
    ["expires_at", "TIMESTAMP", "нет", "—", "Конец сессии, плюс 12 часов"],
  ]],
  ["department", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ подразделения"],
    ["name", "VARCHAR(100)", "нет", "UNIQUE", "Название отделяется от других"],
    ["parent_id", "INT", "да", "FK на department", "Родитель. Пусто у корня"],
  ]],
  ["employee", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ карточки сотрудника"],
    ["user_id", "INT", "нет", "FK, UNIQUE", "Ровно одна карточка на учётную запись"],
    ["department_id", "INT", "нет", "FK", "Где работает"],
    ["position", "VARCHAR(100)", "нет", "—", "Должность"],
    ["phone", "VARCHAR(30)", "нет", "DEFAULT ''", "Телефон, может быть пустой строкой"],
  ]],
  ["project", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ проекта"],
    ["name", "VARCHAR(150)", "нет", "—", "Название. Уникальность не требуется"],
    ["department_id", "INT", "нет", "FK", "Какой отдел ведёт проект"],
    ["started_on", "DATE", "нет", "—", "Дата начала"],
  ]],
  ["counterparty", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ контрагента"],
    ["name", "VARCHAR(150)", "нет", "—", "Наименование"],
    ["inn", "VARCHAR(12)", "нет", "UNIQUE, CHECK", "10 или 12 цифр, шаблон в CHECK"],
  ]],
  ["document_kind", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ вида"],
    ["name", "VARCHAR(80)", "нет", "UNIQUE", "Чертёж, счёт, акт и другие виды"],
  ]],
  ["document", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ документа"],
    ["title", "VARCHAR(255)", "нет", "—", "Заголовок. При загрузке берётся из имени файла"],
    ["file_name", "VARCHAR(255)", "нет", "—", "Исходное имя файла"],
    ["file_type", "VARCHAR(3)", "нет", "CHECK pdf, dwg, dxf", "Страница сейчас принимает только pdf"],
    ["status", "VARCHAR(10)", "нет", "DEFAULT uploaded, CHECK", "uploaded, processing, done, error"],
    ["project_id", "INT", "да", "FK", "Проект. Пусто, если на форме его не выбрали"],
    ["counterparty_id", "INT", "да", "FK", "Контрагент"],
    ["kind_id", "INT", "да", "FK", "Вид документа"],
    ["uploaded_by", "INT", "нет", "FK на employee", "Кто загрузил. Это id сотрудника, не пользователя"],
    ["uploaded_at", "TIMESTAMP", "нет", "—", "Момент загрузки"],
    ["updated_at", "TIMESTAMP", "нет", "—", "Момент изменения. На UPDATE его пишет триггер"],
  ]],
  ["document_page", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ страницы"],
    ["document_id", "INT", "нет", "FK, UNIQUE с page_no", "Документ"],
    ["page_no", "INT", "нет", "CHECK page_no > 0", "Номер с 1"],
    ["page_kind", "VARCHAR(10)", "нет", "CHECK text, vector, raster", "Чем страница является"],
    ["method", "VARCHAR(6)", "нет", "CHECK code, neural", "Чем получен текст. Загрузка пишет code"],
    ["markdown", "TEXT", "нет", "—", "Текст страницы"],
  ]],
  ["tag", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ метки"],
    ["name", "VARCHAR(50)", "нет", "UNIQUE", "Короткое имя метки"],
  ]],
  ["document_tag", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ связи документ—метка"],
    ["document_id", "INT", "нет", "FK, UNIQUE с tag_id", "Документ"],
    ["tag_id", "INT", "нет", "FK", "Метка"],
    ["assigned_at", "TIMESTAMP", "нет", "DEFAULT now()", "Когда метку поставили"],
  ]],
  ["document_note", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ примечания"],
    ["document_id", "INT", "нет", "FK", "К какому документу"],
    ["author_id", "INT", "нет", "FK на employee", "Кто написал"],
    ["body", "TEXT", "нет", "CHECK длина после обрезки пробелов > 0", "Текст. Пустая строка не проходит"],
    ["created_at", "TIMESTAMP", "нет", "DEFAULT now()", "Когда написали"],
  ]],
  ["project_assignment", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ назначения"],
    ["project_id", "INT", "нет", "FK, UNIQUE с employee_id", "Проект"],
    ["employee_id", "INT", "нет", "FK", "Сотрудник"],
    ["duty", "VARCHAR(100)", "нет", "CHECK длина > 0", "Обязанность на проекте"],
  ]],
  ["document_role", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ связи документ—роль"],
    ["document_id", "INT", "нет", "FK, UNIQUE с role_id", "Документ"],
    ["role_id", "INT", "нет", "FK", "Предметная роль"],
    ["source", "VARCHAR(6)", "нет", "CHECK auto, manual", "auto — по словам, manual — админ"],
  ]],
  ["backup_log (служебная)", [
    ["id", "SERIAL", "нет", "PRIMARY KEY", "Ключ записи журнала"],
    ["started_at", "TIMESTAMP", "нет", "—", "Начало копирования"],
    ["finished_at", "TIMESTAMP", "да", "—", "Конец. Пусто, пока операция не завершилась"],
    ["ok", "BOOLEAN", "нет", "—", "Получилось или нет"],
    ["file_name", "VARCHAR(255)", "нет", "DEFAULT ''", "Имя файла kurs_ГГГГММДД_ЧЧММСС.sql"],
    ["message", "TEXT", "нет", "DEFAULT ''", "Текст результата или ошибки, до 500 символов из кода"],
    ["created_by", "INT", "да", "FK на app_user", "Кто нажал кнопку. Пусто у копии по расписанию"],
  ]],
  ["schema_migration (служебная, создаёт migrate.py)", [
    ["version", "VARCHAR(40)", "нет", "PRIMARY KEY", "Имя шага, например 001_tables"],
    ["applied_at", "TIMESTAMP", "нет", "DEFAULT now()", "Когда шаг применили"],
  ]],
];

function schemaTable() {
  const rows = [{
    header: true,
    cells: ["Таблица и столбец", "Тип", "NULL", "Ограничение", "Зачем"].map((text, i) => cell(text, COL[i], true)),
  }];
  for (const [title, cols] of SCHEMA) {
    rows.push({ cells: [spanCell(title, CONTENT)] });
    for (const item of cols) {
      rows.push({ cells: item.map((text, i) => cell(text, COL[i], false)) });
    }
  }
  return makeTable(COL, rows);
}

const FK_W = fitWidth([1900, 1800, 1700, 1400, 3405]);
const FKS = [
  ["user_role", "user_id", "app_user", "CASCADE", "Связи ролей удаляются вместе с учётной записью"],
  ["user_role", "role_id", "role", "CASCADE", "Связи пользователей удаляются вместе с ролью"],
  ["user_session", "user_id", "app_user", "CASCADE", "Сессия без пользователя не нужна"],
  ["department", "parent_id", "department", "RESTRICT", "Нельзя удалить отдел, пока есть подчинённые"],
  ["employee", "user_id", "app_user", "CASCADE", "Карточка 1:1 уходит вместе с учётной записью"],
  ["employee", "department_id", "department", "RESTRICT", "Нельзя удалить отдел, в котором есть люди"],
  ["project", "department_id", "department", "RESTRICT", "Нельзя удалить отдел, у которого есть проекты"],
  ["document", "project_id", "project", "RESTRICT", "Нельзя удалить проект, на который ссылается документ"],
  ["document", "counterparty_id", "counterparty", "SET NULL", "Документ остаётся, ссылка на контрагента обнуляется"],
  ["document", "kind_id", "document_kind", "RESTRICT", "Нельзя удалить вид, пока он стоит на документе"],
  ["document", "uploaded_by", "employee", "RESTRICT", "Нельзя удалить сотрудника, который загружал файлы"],
  ["document_page", "document_id", "document", "CASCADE", "Страницы удаляются вместе с документом"],
  ["document_tag", "document_id", "document", "CASCADE", "Привязки меток удаляются вместе с документом"],
  ["document_tag", "tag_id", "tag", "RESTRICT", "Нельзя удалить метку, пока она кому-то назначена"],
  ["document_note", "document_id", "document", "CASCADE", "Примечания удаляются вместе с документом"],
  ["document_note", "author_id", "employee", "RESTRICT", "Нельзя удалить автора, пока есть его примечания"],
  ["project_assignment", "project_id", "project", "CASCADE", "Назначения уходят вместе с проектом"],
  ["project_assignment", "employee_id", "employee", "CASCADE", "Назначения уходят вместе с сотрудником"],
  ["document_role", "document_id", "document", "CASCADE", "Доступ по ролям уходит вместе с документом"],
  ["document_role", "role_id", "role", "CASCADE", "Связи документов уходят вместе с ролью"],
  ["backup_log", "created_by", "app_user", "SET NULL", "Журнал остаётся, если учётную запись удалили"],
];

function fkTable() {
  const head = ["Дочерняя таблица", "Столбец", "Родитель", "ON DELETE", "Почему так"].map((text, i) => cell(text, FK_W[i], true));
  const rows = [{ header: true, cells: head }];
  for (const item of FKS) {
    rows.push({ cells: item.map((text, i) => cell(text, FK_W[i], false)) });
  }
  return makeTable(FK_W, rows);
}

const IX_W = fitWidth([2800, 2200, 2200, 3005]);
const INDEXES = [
  ["idx_document_status", "document (status)", "нет, это не внешний ключ", "Фильтр списка по статусу"],
  ["idx_document_uploaded_at", "document (uploaded_at)", "нет", "Период в отчётах и сортировка по дате"],
  ["idx_document_project", "document (project_id)", "да", "Соединение с проектом"],
  ["idx_document_counterparty", "document (counterparty_id)", "да", "Отчёт по контрагентам и соединение"],
  ["idx_document_kind", "document (kind_id)", "да", "Фильтр и отчёт по виду"],
  ["idx_document_uploaded_by", "document (uploaded_by)", "да", "Кто сколько загрузил"],
  ["idx_page_document", "document_page (document_id)", "да", "Страницы документа. Пара (document_id, page_no) и так уникальна"],
  ["idx_employee_department", "employee (department_id)", "да", "Сотрудники отдела"],
  ["idx_project_department", "project (department_id)", "да", "Проекты отдела и функция подсчёта"],
  ["idx_note_document", "document_note (document_id)", "да", "Примечания документа"],
  ["idx_user_role_role", "user_role (role_id)", "да", "Кто состоит в роли. user_id уже первый столбец UNIQUE"],
  ["idx_document_role_role", "document_role (role_id)", "да", "Документы роли. document_id уже первый столбец UNIQUE"],
  ["idx_session_user", "user_session (user_id)", "да", "Сессии пользователя при блокировке"],
];

function indexTable() {
  const head = ["Индекс", "Столбцы", "Внешний ключ", "Зачем"].map((text, i) => cell(text, IX_W[i], true));
  const rows = [{ header: true, cells: head }];
  for (const item of INDEXES) {
    rows.push({ cells: item.map((text, i) => cell(text, IX_W[i], false)) });
  }
  return makeTable(IX_W, rows);
}

const ROLE_W = fitWidth([1800, 1600, 2200, 4605]);
const ROLES = [
  ["admin", "пусто", "все флаги TRUE", "Администратор, видит все документы"],
  ["Сотрудник", "пусто", "upload, edit, report", "Загрузка, правка, отчёты. Удаления и копий нет"],
  ["Читатель", "пусто", "все флаги FALSE", "Только просмотр доступных документов"],
  ["Конструктор", "чертёж, деталь, сборка, масштаб, размер", "все флаги FALSE", "Предметная роль чертежей"],
  ["Бухгалтер", "счёт, акт, накладная, сумма, НДС", "все флаги FALSE", "Предметная роль счетов и актов"],
];

function roleTable() {
  const head = ["Роль", "keywords", "Флаги", "Смысл"].map((text, i) => cell(text, ROLE_W[i], true));
  const rows = [{ header: true, cells: head }];
  for (const item of ROLES) {
    rows.push({ cells: item.map((text, i) => cell(text, ROLE_W[i], false)) });
  }
  return makeTable(ROLE_W, rows);
}

const USER_W = fitWidth([1600, 2200, 3400, 3005]);
const USERS = [
  ["admin", "Администратор", "admin", "совпадает с логином"],
  ["ivanov", "Иванов И. И.", "Сотрудник и Конструктор", "совпадает с логином"],
  ["petrova", "Петрова А. А.", "Сотрудник и Бухгалтер", "совпадает с логином"],
  ["sidorov", "Сидоров С. С.", "Читатель и Конструктор", "совпадает с логином"],
  ["empNN", "имя из Faker", "Читатель и случайная предметная роль", "demo1234"],
];

function userTable() {
  const head = ["Логин", "ФИО", "Роли", "Пароль на стенде"].map((text, i) => cell(text, USER_W[i], true));
  const rows = [{ header: true, cells: head }];
  for (const item of USERS) {
    rows.push({ cells: item.map((text, i) => cell(text, USER_W[i], false)) });
  }
  return makeTable(USER_W, rows);
}

function titleChildren() {
  return [
    center("МИНИСТЕРСТВО НАУКИ И ВЫСШЕГО ОБРАЗОВАНИЯ", { after: 0 }),
    center("РОССИЙСКОЙ ФЕДЕРАЦИИ", { after: 240 }),
    center("ФЕДЕРАЛЬНОЕ ГОСУДАРСТВЕННОЕ БЮДЖЕТНОЕ ОБРАЗОВАТЕЛЬНОЕ УЧРЕЖДЕНИЕ ВЫСШЕГО ОБРАЗОВАНИЯ", { after: 240 }),
    center("«БЕЛГОРОДСКИЙ ГОСУДАРСТВЕННЫЙ ТЕХНОЛОГИЧЕСКИЙ УНИВЕРСИТЕТ им. В. Г. Шухова»", { bold: true, after: 0 }),
    center("(БГТУ им. В. Г. Шухова)", { bold: true, after: 720 }),
    center("Кафедра программного обеспечения вычислительной", { after: 0 }),
    center("техники и автоматизированных систем", { after: 960 }),
    center("Курсовая работа", { bold: true, after: 120 }),
    center("по дисциплине: «Базы данных»", { after: 240 }),
    center("РАЗРАБОТКА ПРИЛОЖЕНИЯ ДЛЯ РАБОТЫ С БАЗОЙ ДАННЫХ УЧЁТА И РАСШИФРОВКИ ТЕХНИЧЕСКОЙ ДОКУМЕНТАЦИИ", { after: 960 }),
    right("Выполнил ст. группы ВТ-241", { after: 0 }),
    right("Зиновьев Данил Александрович", { after: 240 }),
    right("Руководитель:", { after: 0 }),
    right("ст. преподаватель Панченко М. В.", { after: 0 }),
    center("Белгород, 2026", { before: 1440, after: 0 }),
  ];
}

function body() {
  const out = [];
  out.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    keepNext: true,
    spacing: { line: 360, before: 0, after: 240 },
    children: [run("Содержание", { bold: true })],
  }));
  out.push(new TableOfContents("Содержание", { hyperlink: true, headingStyleRange: "1-3" }));

  out.push(h1("Задание"));
  out.push(p("Курсовую работу я выполнял как типовой проект по дисциплине «Базы данных». Предметная область — учёт и расшифровка технической документации: чертежи, счета, акты и другие файлы, которые отдел хранит не только как вложения, но и как текст, пригодный для поиска и выдачи по ролям."));
  out.push(p("Нужно спроектировать реляционную базу не меньше чем на 10 предметных сущностей, привести отношения к третьей нормальной форме и закрыть целостность ключами, UNIQUE, NOT NULL и CHECK. Приложение должно работать через ORM, а не через ручное администрирование СУБД. Обязательны базовые задания 1–3 и не меньше трёх вариативных."));
  out.push(p("Базовое задание 1 — вход, роли и разграничение операций. В базе пять ролей: admin, Сотрудник, Читатель, Конструктор и Бухгалтер. Первые три задают полномочия флагами. Конструктор и Бухгалтер задают, какие документы человеку видны, и хранят ключевые слова."));
  out.push(p("Базовое задание 2 — пять отчётов за период с выгрузкой в CSV и PDF. Названия в коде такие: «Реестр документов за период», «Документы по видам», «Сотрудники и число документов», «Контрагенты с числом документов не ниже порога», «Страницы документов за период»."));
  out.push(p("Базовое задание 3 — резервная копия штатным pg_dump, передача по SFTP, имя файла с датой и временем, хранение 7 суток и журнал backup_log."));
  out.push(p("Из вариативных заданий в коде есть четыре. Задание 4 — импорт контрагентов из CSV. Задание 6 — три функции и два триггера, приложение их вызывает. Задание 11 — пять миграций с откатом последнего шага, две из них меняют данные. Задание 13 — Docker Compose: том pgdata, переменные окружения, healthcheck у базы и запуск комплекса одной командой."));
  out.push(p("Остальные вариативные задания методички в репозитории не реализованы: нет журнала аудита изменений строк, нет эксперимента с уровнями изоляции, нет замера на миллионе строк, нет полнотекстового индекса, материализованных представлений, тестов и CI, Redis и Grafana. В записке они не описаны как сделанные."));

  out.push(h1("Введение"));
  out.push(p("Отделу, который выпускает чертежи и одновременно получает счета, неудобно искать нужный лист в общей папке. Файл PDF либо содержит текст, либо является сканом. Человеку нужен не только исходный файл, но и текст страниц, а конструктору не нужно видеть чужие счета."));
  out.push(p("Цель работы — база и веб-приложение, в которых документ после загрузки разбирается по страницам, текст сохраняется в PostgreSQL, а видимость определяется общими ролями пользователя и документа."));
  out.push(p("Задачи такие. Описать процесс учёта и роли людей. Спроектировать 10 предметных сущностей и служебные таблицы, не выдавая служебные за предметные. Задать внешние ключи с конкретным ON DELETE, индексы, функции и триггеры. Сделать приложение на Python: вход, загрузка PDF, список, пять отчётов, импорт CSV, копия базы, миграции и контейнеры. Проверить сценарий на учебных записях стенда."));
  out.push(p("Стек я взял из репозитория, а не «вообще современный». СУБД — PostgreSQL 16 в образе postgres:16. Язык — Python 3.12, сервер — FastAPI 0.162.2 и Uvicorn 0.54.0. Доступ к таблицам — Tortoise ORM 1.1.9 поверх asyncpg 0.32.0. Пароли — bcrypt 5.0.0. PDF читает pypdf 7.0.0, отчёт в PDF собирает fpdf2 2.9.0, копию по SFTP отправляет paramiko 5.1.0, учебные строки добирает Faker 40.44.0. Схема поднимается миграциями, а не generate_schemas."));

  out.push(h1("1 Анализ предметной области и постановка задачи"));
  out.push(h2("1.1 Как отдел ведёт документы"));
  out.push(p("В базе есть подразделения. У подразделения может быть родитель: parent_id ссылается на ту же таблицу и может быть пустым. Учебные данные заводят два корня без родителя: «Конструкторский отдел» и «Бухгалтерия». Генератор потом добирает отделы до шести."));
  out.push(p("Проект принадлежит одному подразделению. В миграции 005 это «Ступенчатый вал» с 15 января 2026 года у конструкторов и «Счета поставщикам» с 1 февраля 2026 года у бухгалтерии. Сотрудник назначается на проект отдельно: в project_assignment есть duty, например «Ведущий конструктор» или «Проверка счетов». Один сотрудник на одном проекте встречается не больше одного раза."));
  out.push(p("Документ — загруженный файл. У него есть заголовок, имя файла, тип, статус, необязательные ссылки на проект, контрагента и вид, обязательная ссылка на сотрудника, который загрузил, и две отметки времени. Страницы лежат отдельно: у «Вала ступенчатого» две страницы, у «Счёта № 15» одна. Текст страницы хранится в markdown."));
  out.push(p("Контрагент опознаётся по ИНН. В учебной вставке у «ООО Металл» ИНН из 10 цифр, у «ООО Канцтовары» — из 12. CHECK не пускает другую длину. Вид документа — справочник: «Чертёж», «Счёт», «Акт», генератор добавляет «Накладная», «Спецификация» и «Пояснительная записка», если таких имён ещё нет. Метка — короткое слово, в образце это «вал» и «оплата». У связи документ—метка есть время assigned_at."));
  out.push(p("Примечание пишет сотрудник к документу. Пустой текст не проходит: CHECK смотрит length(btrim(body)) > 0. На странице index.html формы примечания нет, запись есть в маршруте POST /api/documents/{id}/notes и требует can_edit."));

  out.push(h2("1.2 Кто работает с системой"));
  out.push(p("Полномочия и предметная видимость разведены. Роль с пустым keywords — роль полномочий. Роль с непустым keywords — предметная. Так их различает создание пользователя: operation_role_id обязан ссылаться на роль без ключевых слов, domain_role_id — на роль со словами."));
  out.push(p("Администратор (роль admin, is_admin) видит все документы, заводит роли и пользователей, блокирует учётные записи, назначает предметную роль документу вручную и запускает копию. Сотрудник загружает PDF, правит карточку документа через API, строит отчёты и импортирует CSV. Удалять документы флаг can_delete ему не дан. Читатель не загружает и не строит отчёты: ему видны документы его предметных ролей и те, которые загрузил он сам."));
  out.push(p("Конструктор и Бухгалтер сами по себе ничего не разрешают делать. Они определяют набор документов. Иванов — сотрудник и конструктор, Петрова — сотрудник и бухгалтер, Сидоров — читатель и конструктор. Поэтому Сидоров видит чертёж вала, который связан с ролью «Конструктор», и не видит счёт, связанный только с ролью «Бухгалтер». Админ видит оба."));
  out.push(p("У каждого пользователя, который загружает файлы, должна быть строка employee. Если её нет, загрузка отвечает «У пользователя нет карточки сотрудника». В учебной миграции карточки есть у всех четырёх людей: администратор системы, инженер-конструктор, бухгалтер и нормоконтролёр."));

  out.push(h2("1.3 Что система должна уметь"));
  out.push(p("Вход по логину и паролю, выход и смена пароля. Блокировка своей учётки запрещена. После блокировки чужие сессии этого пользователя удаляются."));
  out.push(p("Загрузка PDF не больше 15 МБ. Каждая страница становится строкой document_page. Если на странице есть текст, page_kind = text и markdown равен этому тексту. Если текста нет, page_kind = raster и markdown — фраза, что это картинка или скан. Метод в обоих случаях code."));
  out.push(p("После страниц приложение вызывает fn_role_ids_for_text и пишет document_role со source = auto. В функцию попадает только текст страниц с page_kind = text. Страницы raster и vector в подбор не входят. Если слово не совпало, связи нет, пока админ не назначит предметную роль вручную, source = manual."));
  out.push(p("Список документов с поиском по заголовку и имени файла, фильтром статуса, сортировкой и страницами по 20 записей. Карточка показывает собранный markdown. Файл .md скачивается отдельным маршрутом. Имя берётся из file_name, расширение заменяется на .md."));
  out.push(p("Пять отчётов за период, CSV и PDF. Импорт контрагентов из CSV со столбцами name и inn. Копия базы по кнопке и по таймеру. Журнал последних 20 копий."));
  out.push(p("На странице нет кнопок правки, удаления и примечания, хотя маршруты PATCH, DELETE и notes в main.py есть. Нет и выбора проекта, вида и контрагента при загрузке: форма отправляет только файл. Эти поля остаются пустыми, пока их не зададут запросом к API."));

  out.push(h2("1.4 Нефункциональные требования"));
  out.push(p("База — серверная, не встроенная. Приложение подключается ролью kurs_app и не получает права DDL. Пароль этой роли и пароль миграций читаются из окружения. В исходниках их нет."));
  out.push(p("Пароли людей хранятся как bcrypt со случайной солью. MD5 и SHA-256 для пароля не используются, это прямо отмечено в passwords.py. Сессия — случайный token в cookie kurs_session с флагами httponly и samesite=lax, срок 12 часов. Признак Secure в коде не ставится: стенд открыт по http://127.0.0.1:8000."));
  out.push(p("Операционные таблицы document и document_page генератор доводит до 1000 документов и до страниц того же порядка. Справочники меньше: контрагентов генератор добирает до 30, проектов до 15, сотрудников до 12, отделов до 6."));
  out.push(p("Ошибки уникальности и чужих ключей Tortoise отдаёт как IntegrityError. Обработчик отвечает 400 и текстом «База отклонила запись: такое значение уже есть или ссылка неверна», без внутреннего SQL наружу."));

  out.push(h2("1.5 Процесс работы с документом"));
  out.push(p("Основной путь короткий. Человек входит. Если у роли есть can_upload, он выбирает PDF и нажимает «Разобрать и сохранить». Сервер проверяет расширение, пустоту и размер. Дальше создаёт document со статусом processing, разбирает страницы, в одной транзакции пишет document_page и document_role, переводит статус в done. Человек открывает карточку и скачивает .md."));
  out.push(p("Если файл пустой, не PDF или больше 15 МБ, строка document не создаётся. Если файл похож на PDF, но pypdf его не читает, строка уже создана: транзакция страниц откатывается, статус становится error. Закрытый паролем PDF и PDF без страниц попадают в эту ветку."));
  out.push(...figure(path.join(IMG, "01_flow.png"), "Рисунок 1 — Блок-схема процесса работы с документом"));

  out.push(h1("2 Проектирование базы данных"));
  out.push(h2("2.1 Почему PostgreSQL"));
  out.push(p("Методичка требует клиент-серверную СУБД. Взял PostgreSQL 16: внешние ключи, CHECK, функции на SQL, триггеры PL/pgSQL и pg_dump есть в самой СУБД, отдельный сервер отчётов не нужен. Образ в compose — postgres:16. Порт на хосте 5433, чтобы не столкнуться с локальной службой на 5432. Внутри сети контейнеров приложение ходит на db:5432."));
  out.push(p("Представлений в миграциях нет. Сборку markdown и подбор ролей делают функции, а не VIEW. Это честно зафиксировано: раздел про триггеры ниже описывает функции, а не выдуманные представления."));

  out.push(h2("2.2 Десять предметных сущностей"));
  out.push(p("В models.py десятка названа явно: department, employee, project, counterparty, document_kind, document, document_page, tag, document_note, project_assignment. Учётные записи, роли, сессии, журнал копий и schema_migration в неё не входят."));
  out.push(p("document_tag и document_role — связи многие-ко-многим со своими столбцами. У первой есть assigned_at, у второй source. Пустой связкой их назвать нельзя, но в десятку они не поставлены: это реализация связей «документ помечен меткой» и «документ доступен роли». На диаграмме Чена они ромбы, а не одиннадцатая сущность. user_role устроена так же между учётной записью и ролью и лежит в служебном блоке."));
  out.push(p("Связь один-к-одному одна: employee.user_id уникален и ссылается на app_user. Связи один-ко-многим — подразделение к сотрудникам, проектам и к своим детям; проект и сотрудник к назначениям; документ к страницам, примечаниям, меткам и ролям; сотрудник к загруженным документам и к примечаниям. Многие-ко-многим — документ и метка, документ и роль, пользователь и роль. Назначение на проект тоже связывает две сущности, но у него есть duty, и оно входит в десятку как отдельная сущность."));
  out.push(...figure(path.join(IMG, "02_chen.png"), "Рисунок 2 — ER-диаграмма в нотации Чена"));
  out.push(p("На рисунке 2 прямоугольник — сущность, ромб — связь, подпись 1 или N стоит у конца линии. Десять предметных сущностей нарисованы выше рамки. В рамке служебные таблицы. schema_migration ни на кого не ссылается: её создаёт migrate.py, а не файл 001_tables.up.sql. Полный список атрибутов вынесен в таблицу 1, иначе ромбы и подписи на листе A4 наезжают друг на друга."));
  out.push(p("Ромб «подчиняется» — это parent_id. Родитель один, детей много, ссылка может быть пустой. «Числится» — сотрудник в подразделении. «Ведёт» — проект подразделения. «Участник» и «проект» сходятся в назначении. «Загрузил» — uploaded_by. «Входит» — project_id, ссылка необязательная. «Вид», «контрагент», «страница», «примечание» и «помечен» выходят от документа к справочникам и к страницам. «Автор» идёт от сотрудника к примечанию. «Карточка» — связь 1:1 с учётной записью. «Сессия», «запустил» и «имеет роль» служебные. «Доступ» — document_role, кратность N:N."));

  out.push(h2("2.3 Логическая модель IDEF1X"));
  out.push(p("На рисунке 3 каждая таблица — блок. Вверху имя, под чертой первичный ключ, ниже остальные столбцы. FK означает внешний ключ, UQ — уникальность. Линия связи идёт от родителя к ребёнку и заканчивается пустым треугольником на стороне «многие». Если родитель и ребёнок нарисованы друг под другом, линия короткая и вертикальная: app_user — user_session, department — employee, project — project_assignment, document — document_page, tag — document_tag."));
  out.push(p("Остальные внешние ключи проведены по свободным полям между тремя столбцами блоков, поэтому линия не пересекает текст. Конец линии подходит к той строке ребёнка, где записан этот внешний ключ: стрелка от project входит в document напротив project_id, стрелка от department — в project напротив department_id. Там, где одна линия переходит через другую, нарисована дуга. Самоссылка department.parent_id показана петлёй слева от блока. На рисунке есть все 21 внешний ключ из 001_tables.up.sql, а не только пять пар, нарисованных друг под другом."));
  out.push(...figure(path.join(IMG, "03_idef.png"), "Рисунок 3 — Логическая модель в нотации IDEF1X"));

  out.push(h2("2.4 Столбцы"));
  out.push(p("Таблицу 1 я собрал по 001_tables.up.sql и по CREATE TABLE schema_migration в migrate.py. Типы и NULL не округлены. Прочерк в ограничении значит, что отдельного CHECK или UNIQUE на столбце нет, обязательность уже показана в колонке NULL."));
  out.push(tableCaption("Таблица 1 — Столбцы таблиц базы"));
  out.push(schemaTable(), tableGap());
  out.push(p("CHECK, которые не уместились в короткую ячейку, такие. inn контрагента должен целиком совпасть с ^[0-9]{10}$ или с ^[0-9]{12}$. file_type — только pdf, dwg или dxf. status — uploaded, processing, done или error. page_no больше нуля. page_kind — text, vector или raster. method — code или neural. body примечания и duty назначения после обрезки пробелов не пустые. source связи документа и роли — auto или manual."));
  out.push(p("У document_page пара (document_id, page_no) уникальна, поэтому вторая страница с тем же номером не вставится. То же для пар пользователь—роль, документ—метка, проект—сотрудник и документ—роль. У этих связующих таблиц при этом есть собственный id: комментарий в миграции говорит, что так их читает Tortoise."));

  out.push(h2("2.5 Почему это третья нормальная форма"));
  out.push(p("Первая нормальная форма здесь выполнена тем, что повторяющиеся куски вынесены в строки. Текст страниц не лежит списком внутри document: у каждой страницы своя строка document_page. Метки не перечислены в одном столбце документа, для них есть tag и document_tag. Ключевые слова роли хранятся одной текстовой строкой, функция режет её по запятой. Отдельной таблицы слов нет. Для 1НФ значение столбца атомарно как один текст."));
  out.push(p("Вторая нормальная форма не ломается на части ключа, потому что первичный ключ каждой таблицы — один столбец id (у schema_migration — version). Неключевые столбцы зависят от всего ключа просто потому, что делить его не на что. Пара (document_id, page_no) — ещё один ключ страницы, и page_kind, method, markdown зависят от страницы целиком, а не от одного номера."));
  out.push(p("Третья нормальная форма требует, чтобы неключевой столбец не зависел от другого неключевого. Имя отдела не записано в документе и не записано в проекте. Документ хранит project_id, проект хранит department_id, название живёт в department.name. ФИО загрузившего нет в document: там uploaded_by, дальше employee.user_id и app_user.full_name. ИНН не копируется в документ, он в counterparty. Название роли не копируется в document_role."));
  out.push(p("Если бы название отдела лежало в каждой строке document, переименование «Бухгалтерии» потребовало бы обновить все её документы. Это аномалия обновления. Сейчас достаточно одной строки department. Если бы ИНН жил только в документе, контрагента без единого файла нельзя было бы завести, а удаление последнего его документа стирало бы ИНН. Сейчас импорт создаёт counterparty без документов, а удаление документа контрагента не трогает."));
  out.push(p("Отступления от нормализации в миграциях нет. Повторять название отдела в документе ради скорости отчёта я не стал: отчёт и так соединяет document, project и department, а индекс idx_document_project это соединение поддерживает."));

  out.push(h2("2.6 ON DELETE по каждой связи"));
  out.push(p("В 001_tables.up.sql у каждого внешнего ключа написано своё ON DELETE. ON UPDATE не задан ни у одного. В PostgreSQL действие по умолчанию — NO ACTION: при обновлении родительского ключа проверка даст ошибку, если на старое значение ещё ссылаются. Отдельного ON UPDATE CASCADE в скрипте нет, и я его не приписываю."));
  out.push(p("Разница RESTRICT и NO ACTION для этой схемы практическая. RESTRICT проверяет ссылки сразу и не даёт удалить родителя, пока дети есть. NO ACTION можно отложить до конца транзакции, но в скрипте отложенных ограничений нет. Там, где написано RESTRICT, удаление родителя с живыми детьми падает."));
  out.push(tableCaption("Таблица 2 — Действие ON DELETE по внешним ключам"));
  out.push(fkTable(), tableGap());
  out.push(p("SET NULL стоит в двух местах, и оба столбца допускают NULL. Удаление контрагента не должно уничтожать документ: счёт остаётся в архиве, поле counterparty_id становится пустым. Удаление учётной записи не должно стирать журнал копий: created_by обнуляется, файл и признак ok остаются. У плановой копии created_by и так пустой, потому что backup_loop вызывает run_backup(None)."));
  out.push(p("CASCADE на страницах, примечаниях, метках документа и document_role совпадает с тем, как устроен файл: нет документа — нечему хранить страницы. CASCADE на user_session и user_role убирает вход, если учётной записи больше нет. CASCADE на project_assignment с обеих сторон значит, что назначение не имеет смысла ни без проекта, ни без человека."));
  out.push(p("RESTRICT на uploaded_by, author_id, department_id и kind_id защищает историю. Нельзя молча удалить инженера и оставить документы «ничьими», и нельзя удалить вид «Чертёж», пока на него ссылаются строки. Чтобы удалить такой справочник, сначала надо снять ссылки или удалить документы."));
  out.push(p("parent_id тоже RESTRICT. Цикл подразделений скрипт не запрещает: CHECK на отсутствие кольца нет. Запрещено только удалить узел, у которого есть дети. Корень с parent_id IS NULL удаляется, если на него никто не ссылается."));

  out.push(h2("2.7 Индексы"));
  out.push(p("PostgreSQL сам строит индекс по первичному ключу и по UNIQUE. По обычному внешнему ключу индекс не появляется. Это первая строка комментария в 002_indexes.up.sql. Поэтому соединения и фильтры, которые идут не с левого края уникальной пары, получили отдельные индексы."));
  out.push(tableCaption("Таблица 3 — Индексы из миграции 002"));
  out.push(indexTable(), tableGap());
  out.push(p("Четыре внешних ключа в 002 не покрыты отдельным индексом. Это department.parent_id, document_tag.tag_id, document_note.author_id и project_assignment.employee_id. Ещё не покрыт backup_log.created_by. Удаление сотрудника или метки при RESTRICT будет искать детей без отдельного индекса по этому столбцу. На учебном объёме в тысячу документов это терпимо, но дырой индекса это остаётся."));
  out.push(p("Часть ключей закрыта не индексом из 002, а левым столбцом UNIQUE. user_role ищет пользователя по паре (user_id, role_id). document_role ищет документ по (document_id, role_id). document_tag ищет документ по (document_id, tag_id). project_assignment ищет проект по (project_id, employee_id). Второй столбец такой пары этим индексом не обслуживается, поэтому для role_id в 002 есть отдельные idx_user_role_role и idx_document_role_role, а для tag_id и employee_id отдельных индексов нет."));
  out.push(p("idx_page_document на document_id повторяет левый край уникальной пары (document_id, page_no). Оба объекта в базе есть. Для выборки страниц одного документа хватило бы уникальности. Отдельный индекс уже не сужает набор сильнее, чем пара, но миграция его создаёт."));
  out.push(p("idx_document_status и idx_document_uploaded_at — не про внешние ключи. Первый нужен фильтру списка, второй — условию uploaded_at::date BETWEEN в отчётах и сортировке «сначала новые». Сортировка в приложении берётся из белого списка uploaded_at, -uploaded_at, title, status, а не из строки пользователя."));

  out.push(h2("2.8 Функции и триггеры"));
  out.push(p("В 003_routines.up.sql три функции LANGUAGE sql STABLE и два триггера BEFORE UPDATE. Приложение вызывает функции, а не копирует правило в Python. Откат 003 снимает сначала триггеры, потом функции."));
  out.push(p("fn_document_markdown(p_document_id) собирает markdown страниц через string_agg с разделителем пустая строка и порядком page_no. Если страниц нет, coalesce даёт пустую строку, а не NULL. Карточка документа и скачивание .md берут текст так:"));
  out.push(...code([
    "SELECT fn_document_markdown($1) AS markdown",
  ]));
  out.push(p("fn_role_ids_for_text(p_text) возвращает id ролей, у которых keywords не пустой и хотя бы одно слово после запятой входит в текст. Сравнение идёт в нижнем регистре, буква ё заменяется на е и в слове, и в тексте. Пустые куски между запятыми отбрасываются. Роли полномочий с пустым keywords в выборку не попадают, поэтому admin, Сотрудник и Читатель документу сами не назначаются."));
  out.push(p("Вызов из загрузки передаёт в функцию только страницы page_kind = text. Учебный чертёж вала имеет page_kind = vector на первой странице, поэтому повторный автоподбор по этому markdown слово «масштаб» не увидел бы. Связь с ролью «Конструктор» в миграции 005 вставлена готовой строкой source = auto, а не прогоном функции."));
  out.push(p("fn_department_document_count(p_department_id, p_from, p_to) считает документы проектов этого отдела, у которых дата uploaded_at лежит в периоде включительно. Соединение с project внутреннее, поэтому документ с пустым project_id в счёт не входит. Маршрут /api/department-count вызывает функцию и требует can_report. Кнопки этого счёта на странице нет."));
  out.push(p("Триггер document_touch на любом UPDATE документа ставит NEW.updated_at = now(). Поэтому правка заголовка в patch_document не присваивает updated_at в Python: столбец обновит триггер. На INSERT триггер не срабатывает, и загрузка сама записывает оба времени."));
  out.push(p("Триггер document_status висит на UPDATE OF status. Если новый статус done и в document_page нет ни одной строки этого документа, он делает RAISE EXCEPTION с текстом «нельзя закрыть документ без страниц». Генератор сначала вставляет страницы при статусе processing и только потом переводит строки в done. Загрузка делает то же внутри транзакции. Прямой UPDATE status = 'done' на пустом документе база отвергнет и без приложения."));
  out.push(p("Оба триггера — BEFORE UPDATE. Когда меняется именно status, срабатывают оба. Имя document_status идёт раньше document_touch, поэтому сначала проверяется наличие страниц, и только потом, если исключения не было, проставляется updated_at."));
  out.push(p("Правило «нельзя закрыть пустой документ» стоит в базе, а не только в Python. Проверка размера файла и того, что это PDF, остаётся в приложении: базе незачем читать байты файла, она видит уже готовые строки. Подбор ролей по словам тоже в базе, чтобы замена ё на е не разъехалась между двумя копиями кода."));

  out.push(h2("2.9 Роли в базе и учётная запись kurs_app"));
  out.push(p("Разграничение людей я сделал флагами в таблице role, а не отдельными ролями PostgreSQL на каждого сотрудника. Иначе создание пользователя из формы требовало бы CREATE ROLE. Люди входят в приложение, а к PostgreSQL приложение ходит одной учётной записью."));
  out.push(tableCaption("Таблица 4 — Роли из миграции 004"));
  out.push(roleTable(), tableGap());
  out.push(p("Флаги складываются по ИЛИ по всем ролям пользователя. Если среди них есть is_admin, все флаги становятся истинными, даже если вторая роль их не включает. Поэтому у admin не нужно дублировать права в keywords."));
  out.push(p("Видимость документов — отдельное правило, не флаг. Если пользователь не админ, список фильтруется так: есть связь document_role с ролью, которая есть у пользователя в user_role, или документ загружен его карточкой сотрудника. Админ фильтр не проходит и видит все строки."));
  out.push(p("Учётка приложения называется kurs_app. Её создаёт migrate.py от имени MIGRATE_USER, в образце это postgres. Если роли ещё нет, выполняется CREATE ROLE kurs_app LOGIN, затем пароль берётся из DB_PASSWORD. Ей выдаются CONNECT на базу kurs, USAGE на схему public, SELECT, INSERT, UPDATE, DELETE на все таблицы, USAGE и SELECT на последовательности и EXECUTE на функции."));
  out.push(p("CREATE TABLE, DROP и другие права DDL этой команде GRANT не выдаются. Отдельно я сделал REVOKE INSERT, UPDATE, DELETE ON schema_migration, а SELECT оставил. Приложение может прочитать, какие шаги применены, но не может дописать или стереть версию миграции. Миграции гоняет другая учётка."));
  out.push(p("Пароль kurs_app подставляется в ALTER ROLE. Это не параметр $1: у такой команды asyncpg не принимает привязку значения тем же способом, что у SELECT. Кавычка в пароле удваивается. Остальные запросы к данным, включая отчёты и функции, передают значения отдельно от текста SQL."));
  out.push(p("Проверить права можно под учёткой kurs_app: SELECT из document проходит, а DELETE из schema_migration база отклоняет с ошибкой permission denied. Строки таблицы приложение видит, но версию миграции не меняет. Сами миграции запускает отдельная учётная запись из MIGRATE_USER, поэтому у приложения нет DDL даже на собственные таблицы."));
  out.push(p("Пароль kurs_app в код не вписан. При каждом запуске migrate.py роль создаётся, если её ещё нет, и пароль переустанавливается из DB_PASSWORD. Если пароль в .env поменяли, достаточно повторить миграцию: роль и строка подключения снова совпадут, руками ALTER ROLE выполнять не нужно."));

  out.push(h1("3 Проектирование и разработка приложения"));
  out.push(h2("3.1 Модули"));
  out.push(p("Код лежит в каталоге app. Точка входа — main.py: маршруты FastAPI, сборка ответа и транзакция загрузки. auth.py проверяет cookie и флаги. models.py описывает таблицы. reports.py считает пять отчётов и пишет CSV и PDF. backup.py вызывает pg_dump и SFTP. importer.py читает CSV контрагентов. migrate.py применяет и откатывает шаги. generate_data.py добирает учебные строки. pdf_text.py разбирает PDF. passwords.py считает bcrypt. config.py читает .env."));
  out.push(...figure(path.join(IMG, "04_modules.png"), "Рисунок 4 — Схема модулей приложения"));
  out.push(p("Стрелки на рисунке 4 идут по шинам над рядами и не пересекают прямоугольники. config.py стоит отдельно, потому что его читают и сервер, и миграции, и генератор, и копия. Схему таблиц Tortoise не создаёт: в RegisterTortoise передано generate_schemas=False."));

  out.push(h2("3.2 Почему Tortoise и как отображены связи"));
  out.push(p("FastAPI в этом проекте асинхронный, asyncpg тоже. Tortoise ORM умеет async-модели без своего слоя поверх Django. Модель один в один совпадает с именем таблицы в Meta.table. Поля CharField и TextField повторяют длины из SQL, но CHECK и часть DEFAULT остаются в миграции: ORM схему не пересоздаёт и не является источником правды."));
  out.push(p("Связь многие-ко-многим я не описывал полем ManyToManyField. У каждой такой связи есть свой id и, кроме user_role, ещё и свой столбец. Поэтому это отдельные модели UserRole, DocumentTag, DocumentRole и ProjectAssignment с unique_together на пару внешних ключей. Так же устроен и SQL."));
  out.push(p("Обычная связь — ForeignKeyField с тем же on_delete, что в скрипте: CASCADE, RESTRICT или SET_NULL. Один-к-одному у сотрудника — OneToOneField на app_user, source_field user_id. У документа поле uploaded_by не может называться в базе uploaded_by_id, поэтому задан source_field=\"uploaded_by\". То же у backup_log.created_by."));
  out.push(p("Необязательные ссылки документа помечены null=True: проект, контрагент и вид. Родитель подразделения тоже null. Список документов для не-админа строится фильтром Q по цепочке document_roles__role__user_roles__user_id либо по uploaded_by__user_id. Это и есть соединение через связующие таблицы без ручной склейки SQL."));

  out.push(h2("3.3 Загрузка PDF"));
  out.push(p("На рисунке 5 пользователь уже на странице и отправляет файл. main.py проверяет право can_upload, имя и размер, пишет document со статусом processing, вызывает extract_pages в потоке, чтобы не держать цикл событий на разборе, затем в транзакции вставляет страницы, подбирает роли и ставит done."));
  out.push(...figure(path.join(IMG, "05_sequence.png"), "Рисунок 5 — Диаграмма последовательности загрузки PDF"));
  out.push(p("extract_pages открывает байты через PdfReader. Зашифрованный файл отвергается. Пустой документ без страниц тоже. Текст страницы обрезается по краям. Если после этого строка не пустая, вид страницы text. Иначе raster и фиксированная фраза про скан. vector эта функция не ставит. neural не ставит."));
  out.push(p("Нейросеть в этой версии не вызывается. Столбец method допускает значение neural, и в учебной строке счёта одна страница помечена raster и neural, но загрузка из приложения всегда пишет method = code. Об этом прямо сказано в модуле pdf_text.py."));
  out.push(p("Дальше assign_by_keywords склеивает markdown только текстовых страниц и выполняет SELECT role_id FROM fn_role_ids_for_text($1). Для каждого id, которого ещё нет в document_role, создаётся строка source = auto. Повторная загрузка того же логического документа не обновляет старый: каждый POST создаёт новый document."));

  out.push(h2("3.4 Задание 1. Вход и права"));
  out.push(p("Роли и флаги описаны в разделе 2.9. Здесь — как их читает приложение. Пароль проверяется так:"));
  out.push(...code([
    "user = await AppUser.get_or_none(login=body.login.strip())",
    "if user is None or not password_ok(body.password, user.password_hash):",
    "    raise HTTPException(status_code=401, detail=\"Неверный логин или пароль\")",
  ]));
  out.push(p("Одинаковый текст ошибки на неизвестный логин и на неверный пароль не говорит, какое из двух угадано. Заблокированный пользователь получает 403 «Учётная запись заблокирована» уже после проверки пароля."));
  out.push(p("Хеш считается bcrypt.hashpw со случайной солью gensalt. Проверка — bcrypt.checkpw. Битый хеш в password_ok даёт False, а не падение запроса. Смена пароля требует старый пароль и новый не короче 4 символов. На странице у поля нового пароля тот же minlength."));
  out.push(p("После удачного входа в user_session пишется token из secrets.token_urlsafe(32), created_at и expires_at = сейчас плюс 12 часов. Cookie живёт столько же. Выход удаляет строку сессии и стирает cookie. Просроченная сессия при следующем запросе удаляется и требует войти снова."));
  out.push(p("need(\"can_upload\") и остальные флаги — зависимость FastAPI. Нет флага — ответ 403 «Недостаточно прав». Страница прячет блоки по тем же флагам: загрузка по can_upload, отчёты по can_report, импорт по can_edit, блок администратора по is_admin. Прямой вызов API без флага всё равно получит 403, скрытый блок на это не полагается."));
  out.push(p("Админ создаёт роль с именем, описанием и словами. Если роль с таким именем есть, ответ 400. Новый пользователь получает одну роль полномочий и необязательную предметную, плюс карточку employee в выбранном отделе. Телефон при этом пишется пустой строкой. Заблокировать себя нельзя. Блокировка чужого пользователя удаляет его сессии."));
  out.push(p("Ручное назначение роли документу требует can_manage_users, предметную роль со словами и запрещает повтор пары. is_admin и роли без keywords на документ не ставятся. source такой строки — manual."));

  out.push(h2("3.5 Задание 2. Пять отчётов"));
  out.push(p("Доступ к /api/reports/{code} закрыт флагом can_report. Период обязателен, даты разбираются как ГГГГ-ММ-ДД. Если начало позже конца, ответ 400. Формат только csv или pdf. В выгрузке четыре служебные строки: название, параметры периода и порога, дата формирования и ФИО пользователя. Кириллица в CSV идёт как UTF-8 с BOM, чтобы Excel открыл русский текст. PDF берёт Arial на Windows или DejaVu в контейнере."));
  out.push(p("«Реестр документов за период» соединяет document, project, department и левым соединением вид и контрагента. В отчёт попадают документы, у которых проект заполнен: внутреннее соединение с project отбрасывает пустой project_id. Можно сузить отделом. Сортировка по дате убыванию, не больше 2000 строк. Файл, загруженный с главной страницы без проекта, в этот отчёт не войдёт."));
  out.push(p("«Документы по видам» группирует по имени вида за период и оставляет группы, где число документов не меньше порога. HAVING count(*) >= $3. Вид обязателен во внутреннем соединении, документ без kind_id не попадёт."));
  out.push(p("«Сотрудники и число документов» показывает всех сотрудников выбранного отдела, даже если за период они ничего не загрузили: документ присоединён слева и ограничен датой в условии соединения, а не в WHERE. Столбцы: ФИО, должность, подразделение, число документов."));
  out.push(p("«Контрагенты с числом документов не ниже порога» считает документы контрагента за период и отбрасывает тех, у кого меньше порога. ИНН берётся из counterparty, а не из документа."));
  out.push(p("«Страницы документов за период» выводит заголовок, номер страницы, page_kind и method. Нужен заполненный вид. Можно сузить одним kind_id. Тоже не больше 2000 строк. На странице этот параметр не отправляется, поэтому в запрос уходит NULL и условие «все виды»."));
  out.push(p("PDF печатает первые 40 строк и, если их больше, дописывает, сколько всего и что полный набор в CSV. Параметры отдела и вида в SQL есть, на форме отчёта их нет: уходят только даты и порог. Порог по умолчанию 1."));

  out.push(h2("3.6 Задание 3. Резервная копия"));
  out.push(p("Копию делает pg_dump с ключами --no-owner и --no-acl. Если DOCKER_DB_CONTAINER не пустой, команда идёт через docker exec в контейнер базы. В compose у сервиса app эта переменная задана пустой строкой, и тогда pg_dump запускается в контейнере приложения: в образе стоит postgresql-client. На хосте из .env.example переменная равна kurs-db, то есть копия снимается из контейнера базы."));
  out.push(p("Сначала пробуется DB_USER, при неудаче MIGRATE_USER. Имя файла — kurs_ и метка времени kurs_%Y%m%d_%H%M%S.sql. Байты пишутся в каталог backups и тем же putfo уходят на SFTP в upload/. Учётные данные SFTP читаются из BACKUP_SFTP_HOST, PORT, USER и PASSWORD."));
  out.push(p("Ротация смотрит локальные и удалённые файлы, имя которых начинается на kurs_ и кончается на .sql. Из середины имени читается метка. Если она старше 7 суток (KEEP_DAYS = 7), файл удаляется. Чужие имена не трогаются."));
  out.push(p("Перед работой создаётся строка backup_log с ok = false. Если оба шага прошли, ok становится true и message — «Копия сохранена локально и передана по SFTP». Исключение обрезается до 500 символов и тоже пишется в message. finished_at ставится в конце в любом случае. Кнопка «Сделать копию» требует can_backup и передаёт id пользователя. Список последних 20 записей — тот же флаг."));
  out.push(p("Расписание — цикл backup_loop внутри процесса uvicorn. Он спит BACKUP_INTERVAL_MINUTES, по умолчанию 1440, то есть сутки, и вызывает run_backup(None). Первая копия поэтому не в момент старта, а после первого ожидания. Ноль или отрицательное значение минуты цикл выключает. Отдельного cron в репозитории нет: планировщик сидит в приложении, как допускает методичка."));
  out.push(p("Ошибка копии видна админу в журнале на странице: ok, имя файла и message. Отдельного письма или всплывающего канала нет."));

  out.push(h2("3.7 Задание 4. Импорт CSV"));
  out.push(p("Маршрут POST /api/import/counterparties требует can_edit. Файл читается как UTF-8 с возможным BOM. В заголовке обязаны быть столбцы name и inn. Иначе ValueError и ответ 400, база не открывает транзакцию."));
  out.push(p("Каждая строка проверяется до записи. Пустое имя отклоняется. ИНН должен целиком совпасть с 10 или 12 цифрами, тем же смыслом, что CHECK в базе. Повтор ИНН внутри файла отклоняется. Годные пары копятся в памяти. Номера строк в протоколе считаются с 2, потому что первая строка — заголовок."));
  out.push(p("Дальше одна транзакция. Уже существующие ИНН читаются одним фильтром и попадают в rejected с причиной «такой ИНН уже есть в базе», без обновления имени. Новые строки создаются с именем, обрезанным до 150 символов. Ответ — created и список rejected. Откат всей пачки происходит, если создание бросает исключение: выход из in_transaction по ошибке откатывает вставку. Отклонённые до транзакции строки в базу не попадают по построению, их не нужно откатывать."));
  out.push(p("Сопоставление со справочником — по ИНН, не по названию. Два разных имени с одним ИНН не создадут второго контрагента. На странице блок «Импорт контрагентов» виден только при can_edit, то есть сотруднику и админу, но не читателю."));

  out.push(h2("3.8 Задание 6. Логика в СУБД"));
  out.push(p("Три функции и два триггера разобраны в разделе 2.8. Здесь важно, что приложение их не дублирует. Сборка .md — один вызов fn_document_markdown. Подбор ролей — fn_role_ids_for_text. Счёт документов отдела — fn_department_document_count. updated_at и запрет закрыть документ без страниц держатся триггерами, поэтому правка через SQL упрётся в то же правило."));
  out.push(p("Проверку «это PDF и не больше 15 МБ» оставлять в базе незачем: ограничение про байты запроса, а не про строку таблицы. CHECK на file_type всё равно не даст записать произвольную строку, даже если кто-то обойдёт форму. Разделение такое: формат файла и размер смотрит приложение, состояние строк и текст ролей смотрит СУБД."));
  out.push(p("Что удобнее держать в базе, а что в приложении. В базе держат правила, которые не должны зависеть от клиента: обновление updated_at, запрет закрыть документ без страниц, подбор ролей по ключевым словам и сборку markdown. Плюсы такого решения: правило записано один раз для всех клиентов, его нельзя обойти прямым UPDATE или вторым приложением, оно лежит рядом с данными и не требует выгружать строки в приложение. Минусы: логику на PL/pgSQL труднее покрыть обычными тестами Python, её не видно в коде приложения, она привязана к PostgreSQL и при смене СУБД переписывается, а ошибку ищут по журналу сервера, а не по трассе Python."));
  out.push(p("В приложении остаются задачи, которые к строке таблицы не относятся: проверка расширения и размера файла до чтения, разбор PDF по страницам, разбор CSV с номерами строк и протоколом, вызов pg_dump и отправка копии по SFTP. Плюсы: такой код проще отлаживать и тестировать, он не занимает соединение базы на время разбора файла и переносится на другую СУБД. Минусы: второй клиент или ручной SQL может обойти правило, поэтому проверку приходится повторять в каждом клиенте. Граница проведена по смыслу: целостность строки и производные значения — в базе, работа с файлами, форматами и протоколами — в приложении."));

  out.push(h2("3.9 Задание 11. Пять миграций"));
  out.push(p("Каталог migrations содержит пары up и down. Порядок в migrate.py фиксированный: 001_tables, 002_indexes, 003_routines, 004_reference, 005_samples. Применённые имена лежат в schema_migration. Повторный запуск up пропускает то, что уже есть, и в конце заново выдаёт права kurs_app."));
  out.push(p("001 создаёт 17 таблиц предметной области и служебных, кроме schema_migration. Down одной командой DROP TABLE снимает их в порядке, где дочерние названы раньше родителей. 002 создаёт 13 индексов, down их удаляет. 003 создаёт функции и триггеры, down снимает триггеры и функции. 004 вставляет роли, пользователей, отделы, сотрудников, проекты, контрагентов, виды и метки. 005 вставляет два документа, три страницы, роли документов, метки и два назначения, затем выставляет sequence на max(id)."));
  out.push(p("004 и 005 меняют данные, а не только структуру. Это требование задания 11. Down у 004 удаляет справочники в порядке, который не ломает внешние ключи: сначала метки, виды, контрагенты, проекты, сотрудники, отделы, затем связи пользователей и сами пользователи и роли. Down у 005 удаляет два учебных назначения и два документа. Страницы, метки документов и document_role уходят каскадом от DELETE документа."));
  out.push(p("Команда python -m app.migrate down откатывает только последний применённый шаг и удаляет его строку из schema_migration. Чтобы снять все пять, down нужно вызвать пять раз. Пустой журнал печатает «откатывать нечего». Таблицу schema_migration down миграции 001 не удаляет: её нет в списке DROP."));
  out.push(p("Новый шаг добавляется парой файлов и строкой в список STEPS. Уже выкатанные базы получают только хвост. Текст шага режется на операторы с учётом долларовых кавычек функций, иначе тело fn_document_markdown разорвалось бы на точке с запятой."));

  out.push(h2("3.10 Задание 13. Docker Compose"));
  out.push(p("В compose четыре сервиса. db — postgres:16, контейнер kurs-db, база kurs, порт 5433:5432, том pgdata на /var/lib/postgresql/data. Данные переживают пересоздание контейнера, пока не удалить том."));
  out.push(p("healthcheck есть только у базы: pg_isready -U postgres -d kurs, интервал 5 секунд, таймаут 5 секунд, 20 попыток. У sftp, sftp-init и app проверки нет. Приложение ждёт condition: service_healthy у базы и service_started у sftp. sftp ждёт, пока sftp-init успешно закончится: образ alpine один раз делает chown 1001:1001 каталога данных."));
  out.push(p("sftp — образ atmoz/sftp, порт 2222:22, том sftpdata смонтирован в /home/kursbackup/upload. Пользователь и пароль приходят из BACKUP_SFTP_PASSWORD в команде контейнера. app собирается из Dockerfile, читает env_file .env и поверх подставляет DB_HOST=db, DB_PORT=5432, BACKUP_SFTP_HOST=sftp, BACKUP_SFTP_PORT=22 и пустой DOCKER_DB_CONTAINER."));
  out.push(p("Dockerfile основан на python:3.12-slim, ставит postgresql-client и fonts-dejavu-core, затем зависимости из requirements.txt. Команда контейнера: migrate, generate_data, uvicorn на 0.0.0.0:8000. Повторный старт миграции пропускает готовые шаги. Генератор не дублирует документы, если их уже не меньше 1000."));
  out.push(p("Запуск всего комплекса — docker compose up --build, как написано в README. Только база и приёмник копий, а приложение на своей машине — docker compose up -d db sftp-init sftp и дальше три команды python. Переменные, без которых процесс не стартует, перечислены в .env.example: доступ к базе, отдельный пользователь миграций, пароль суперпользователя образа, параметры SFTP, интервал копии и имя контейнера базы. Значения паролей в записку не копирую."));

  out.push(h2("3.11 Транзакции"));
  out.push(p("Загрузка устроена в два шага. Document.create выполняется до транзакции и фиксирует строку со статусом processing. Разбор страниц идёт вне транзакции базы: это CPU по байтам файла. Затем in_transaction закрывает вставку страниц, запись document_role и смену статуса на done. Исключение откатывает этот блок. После отката обработчик отдельно сохраняет status = error. Поэтому битый PDF оставляет документ без страниц и со статусом ошибки, а не половину страниц."));
  out.push(p("Импорт CSV, наоборот, сначала проверяет файл целиком и только потом открывает транзакцию на вставку. Отклонённые строки в транзакцию не входят. Уже существующий ИНН пропускается внутри транзакции и попадает в протокол, это не повод откатывать остальных новых контрагентов."));
  out.push(p("Уровень изоляции в коде не задаётся. У in_transaction в вызовах нет параметра изоляции. PostgreSQL 16 по умолчанию ставит READ COMMITTED: обычный SELECT видит данные, зафиксированные к началу этого оператора, и не видит чужие незафиксированные строки. Два SELECT в одной транзакции могут увидеть разные зафиксированные данные, если между ними кто-то сделал COMMIT. Грязное чтение на этом уровне в PostgreSQL не появляется. Отдельного эксперимента с REPEATABLE READ и SERIALIZABLE в проекте нет, задание 7 не делалось."));

  out.push(h2("3.12 Параметры запросов"));
  out.push(p("Отчёты передают даты, отдел, вид и порог списком аргументов asyncpg: $1, $2, $3. Текст SQL не склеивается с вводом. Пустой отдел уходит как NULL, и условие ($3::int IS NULL OR dep.id = $3) означает «все отделы». То же для вида в отчёте страниц."));
  out.push(p("Функции вызываются так же: fn_document_markdown($1), fn_role_ids_for_text($1), fn_department_document_count($1, $2, $3). Версия миграции вставляется как INSERT ... VALUES ($1). Фильтры Tortoise по логину, статусу и ИНН тоже не подставляют значение в строку запроса."));
  out.push(p("Сортировка могла бы стать дырой, если бы имя столбца брали из query и вклеивали в ORDER BY. В main.py словарь SORTS допускает только четыре значения, остальное заменяется на -uploaded_at. Имя отчёта сверяется с ключами REPORTS до сборки SQL."));
  out.push(p("Единственное место, где значение попадает в текст команды, — ALTER ROLE для пароля kurs_app в migrate.py. Это не ввод с формы. Кавычка в пароле удваивается. Запросы списка, отчётов и функций так не сделаны."));
  out.push(p("Пример второго отчёта: параметры идут в текст запроса отдельными метками."));
  out.push(...code([
    "SELECT k.name AS kind_name, count(*) AS docs",
    "FROM document d",
    "JOIN document_kind k ON k.id = d.kind_id",
    "WHERE d.uploaded_at::date BETWEEN $1 AND $2",
    "GROUP BY k.name",
    "HAVING count(*) >= $3",
    "ORDER BY docs DESC",
  ]));
  out.push(p("Вызов: rows = await conn.execute_query_dict(sql, [start, end, min_count]). asyncpg отправляет значения отдельно от текста, поэтому кавычка в названии отдела не разорвёт запрос. Приведение $3::int нужно потому, что при пустом пороге в параметр уходит None, и без явного типа PostgreSQL не может вывести тип третьего параметра."));

  out.push(h1("4 Тестирование и демонстрация"));
  out.push(h2("4.1 Сценарий на стенде"));
  out.push(p("Ниже стенд, не боевая эксплуатация. Пароли четырёх учебных людей совпадают с логином. Это записано в README и повторено на странице входа для admin, ivanov и petrova. Сидоров в подсказке под формой не указан, но в миграции 004 он есть. Пароли генератора другие: все созданные им учётки получают demo1234."));
  out.push(p("Номер в логине генератора равен текущему числу сотрудников плюс один. После 005 сотрудников уже четыре, поэтому первые созданные логины — emp05 … emp12, а не emp01. Если бы employee была пустой, первая запись называлась бы emp01 и пароль у неё был бы тот же demo1234. Имена этих людей берёт Faker, в записке я их не выдумываю."));
  out.push(tableCaption("Таблица 5 — Учётные записи стенда"));
  out.push(userTable(), tableGap());
  out.push(p("Шаг 1. Войти как sidorov. Пароль sidorov. На странице видны ФИО и роли «Читатель, Конструктор». Блока загрузки нет: can_upload ложен. Блока отчётов нет. Импорта нет. Админского блока нет. В списке должен быть «вал_ступенчатый.pdf»: у документа роль «Конструктор», source auto. «счёт_15.pdf» привязан к «Бухгалтеру», Сидоров его не загружал, поэтому в его списке счёта нет. Открытие чертежа показывает markdown двух страниц и ссылку «Скачать .md»."));
  out.push(p("Шаг 2. Выйти и войти как ivanov, пароль ivanov. Появляется загрузка PDF: роль «Сотрудник» даёт can_upload и can_edit, поэтому виден и импорт CSV. Отчёты тоже видны, флаг can_report у сотрудника есть. Журнала копий нет: can_backup только у admin. Иванов выбирает небольшой PDF и нажимает «Разобрать и сохранить». В списке появляется новый файл со статусом «готово» или «ошибка». У готового документа в карточке текст страниц. Роль подберётся только если в текстовых страницах встретится слово конструктора или бухгалтера."));
  out.push(p("Шаг 3. Войти как admin, пароль admin. Видны загрузка, отчёты, импорт и блок «Администратор»: новая роль, новый пользователь, назначение роли документу, блокировка и кнопка «Сделать копию». Отчёт «Реестр за период» за 2026-01-01 … 2026-12-31 скачивается CSV и PDF. В шапке файла название, период, время и ФИО «Администратор». Журнал копий показывает строки backup_log. Если SFTP или pg_dump на этой машине не настроены, строка будет с ok = false и текстом ошибки, а не пустым экраном."));
  out.push(p("Петрова в сценарии не обязательна, но для проверки видимости полезна: она сотрудник и бухгалтер, поэтому видит счёт и может загрузить файл. Автотестов этого сценария в репозитории нет."));

  out.push(h2("4.2 Что видно на странице"));
  out.push(p("Снимки ниже я снял на работающем стенде: docker compose up, вход admin / admin, в базе документы миграции 005 и генератора. Окно браузера шириной 800 точек, поэтому длинные ячейки таблицы переносятся на вторую строку. Дальше по шагам то, что видно в окне. Без JavaScript страница показывает одну фразу: «Для этой страницы нужен JavaScript.»"));
  out.push(p("Заголовок страницы — «Документы». Под ним пояснение: загрузка PDF, текст страниц сохраняется в базе, роль подбирается по ключевым словам. До входа видна только форма «Вход» с полями логина и пароля и кнопка «Войти» (рисунок 6). Серая строка под формой: «Демо: admin / admin, ivanov / ivanov, petrova / petrova.» Сидорова в этой строке нет."));
  out.push(...figure(path.join(IMG, "06_login.png"), "Рисунок 6 — Страница до входа"));
  out.push(p("После входа форма скрывается. Видны ФИО и список ролей, кнопка «Выйти» и форма смены пароля. Дальше блок «Загрузка PDF» с выбором файла и кнопкой «Разобрать и сохранить». Блок «Список»: поиск, статус (все, готово, ошибка, обрабатывается), сортировка (сначала новые, сначала старые, по названию, по статусу) и кнопка «Показать» (рисунок 7). Таблица, если строки есть: файл, статус, кто загрузил, роли, кнопка «Открыть». Если строк нет, текст «Документов пока нет.» Под таблицей «Назад», номер страницы и «Дальше». Размер страницы в запросе 20, на снимке видна только первая часть списка."));
  out.push(...figure(path.join(IMG, "07_list.png"), "Рисунок 7 — Список документов с фильтрами"));
  out.push(p("Карточка документа показывает имя файла, статус, роли со словами «авто» или «вручную», ссылку «Скачать .md» и текст в pre (рисунок 8). Пустой текст заменяется на «(текста нет)». У этой строки роль «Конструктор (авто)», кнопка «Скачать .md» отдаёт тот же текст отдельным файлом."));
  out.push(...figure(path.join(IMG, "08_card.png"), "Рисунок 8 — Карточка документа и скачивание .md"));
  out.push(p("Блок «Отчёты» содержит пять пунктов: «Реестр за период», «По видам», «Сотрудники», «Контрагенты», «Страницы». Даты по умолчанию 2026-01-01 и 2026-12-31, порог 1, кнопки «Скачать CSV» и «Скачать PDF» (рисунок 9)."));
  out.push(...figure(path.join(IMG, "09_reports.png"), "Рисунок 9 — Блок отчётов"));
  out.push(p("Блок «Импорт контрагентов» объясняет, что нужны столбцы name и inn и что неверные строки не пишутся, в ответе будет список причин (рисунок 10)."));
  out.push(...figure(path.join(IMG, "10_import.png"), "Рисунок 10 — Импорт контрагентов из CSV"));
  out.push(p("Блок «Администратор» содержит формы новой роли, нового пользователя и назначения роли документу, а также список учётных записей с кнопкой «Заблокировать» (рисунок 11, на снимке первые восемь строк из двенадцати). Ниже кнопка «Сделать копию» и журнал копий."));
  out.push(...figure(path.join(IMG, "11_admin.png"), "Рисунок 11 — Блокировка учётных записей"));

  out.push(h2("4.3 Данные и восстановление"));
  out.push(p("Миграция 005 кладёт 2 документа и 3 страницы: у вала страница 1 vector/code и страница 2 raster/neural, у счёта страница 1 text/code с маленькой таблицей Markdown. Генератор, если документов меньше 1000, добавляет недостающие. Каждому новому документу он создаёт ровно одну страницу text/code и одну связь document_role на «Конструктор» или «Бухгалтер» со source = auto. Статус сначала processing, после вставки страниц — done, чтобы триггер пустил закрытие."));
  out.push(p("Повторный запуск, когда документов уже не меньше 1000, новые строки не создаёт и печатает текущее число. Если старт был после 005, к двум учебным документам добавится 998, всего 1000 документов. Страниц при этом будет 3 старых плюс 998 новых, то есть 1001. Это следствие кода, и замер восстановлением, который я сделал ниже, дал ровно эти числа. Если 005 не применяли, числа будут другими: генератор доводит document до 1000 и добавляет столько же новых страниц к тем, что уже были."));
  out.push(p("Восстановление я проверил на этом стенде. Кнопка «Сделать копию» сняла дамп kurs_20261209_163246.sql размером 325 482 байта: файл лёг в каталог backups и был передан по SFTP, в журнале строка с успехом (рисунок 12). До копии в базе kurs было 1000 строк document и 1001 строка document_page."));
  out.push(...figure(path.join(IMG, "12_backup.png"), "Рисунок 12 — Журнал резервных копий"));
  out.push(p("Дальше я создал в том же кластере пустую базу kurs_restore и загрузил в неё дамп командой psql -q -f. Файл я взял из каталога backups, на SFTP лежит его копия того же размера. Счётчики после загрузки: document 1000, document_page 1001, то есть столько же, сколько до копии. Дополнительно сошлись app_user 12, employee 12, role 5 и document_role 1000."));
  out.push(p("Последний шаг — приложение на восстановленной базе. Я запустил его с DB_NAME=kurs_restore на порту 8001: вход admin / admin прошёл, GET /api/documents вернул total = 1000, карточка gen_0995.pdf отдала markdown и ссылку на скачивание. Значит, копия не только загружается в пустую базу, но и сразу обслуживает страницу."));
  out.push(p("Целостность на стенде дополнительно держат ограничения, которые можно задеть руками в psql: второй page_no у того же документа, ИНН из 9 цифр, статус вне списка, done без страниц. Ожидание — ошибка СУБД, а не тихая запись. Автоматического набора таких проверок в репозитории нет."));
  out.push(p("Проверка ограничена одним дампом на 1000 документов. Обрыв передачи по SFTP, нехватку места на диске и запись в базу во время pg_dump я не воспроизводил. При ошибке копия пишет ok = false и текст ошибки, но сама не повторяется: следующая попытка будет по расписанию цикла в приложении. Время снятия и загрузки дампа на таком объёме не показательно, поэтому чисел для него в записке нет."));
  out.push(p("Восстановление шло в тот же кластер и ту же версию PostgreSQL 16. Перенос на другую машину я не проверял; для него нужен тот же образ postgres:16 и файл дампа, а порядок команд такой же."));

  out.push(h1("Заключение"));
  out.push(p("Базу учёта документов я собрал на PostgreSQL 16. Десять предметных сущностей отделены от служебных. Связи один-ко-многим, многие-ко-многим и одна связь один-к-одному заданы внешними ключами. Повторов названия отдела и ИНН в документе нет, отношения в третьей нормальной форме."));
  out.push(p("Задание 1 я сделал флагами role, сессией в user_session, bcrypt и учёткой kurs_app без DDL. Админ, сотрудник и читатель различаются операциями. Конструктор и бухгалтер различают документы."));
  out.push(p("Задание 2 я сделал пятью запросами. В них есть соединение больше чем трёх таблиц в реестре и группировка с HAVING в отчётах по видам и контрагентам. Выгрузка CSV и PDF содержит название, параметры, время и ФИО. Доступ закрыт can_report."));
  out.push(p("Задание 3 я сделал на pg_dump, SFTP, именем с датой и временем, ротацией за 7 суток и журналом backup_log. Расписание — цикл в процессе приложения. Дамп восстановлен в пустую базу: 1000 документов и 1001 страница до и после, приложение на восстановленной базе открывается и показывает те же документы."));
  out.push(p("Задание 4 я сделал импортом контрагентов: проверка заголовка и ИНН, пропуск уже существующих, одна транзакция на вставку и список отклонённых строк."));
  out.push(p("Задание 6 я сделал тремя функциями и двумя триггерами. Приложение вызывает функции параметрами и не пишет updated_at само при правке. Закрыть документ без страниц нельзя даже прямым UPDATE."));
  out.push(p("Задание 11 я сделал пятью шагами с up и down. 004 и 005 меняют данные. Откат снимает один последний шаг за запуск."));
  out.push(p("Задание 13 я сделал compose-файлом. Том pgdata хранит данные базы. Переменные приходят из .env. healthcheck есть у базы и только у неё. Команда docker compose up --build поднимает комплекс, внутри контейнера приложения сначала идут миграции и генератор."));
  out.push(p("Приложение закрывает сценарий целиком: вход по логину и паролю, разбор PDF по страницам, список с поиском и сортировкой, карточку с текстом и скачиванием .md, пять отчётов, импорт контрагентов, копию базы с журналом и восстановление из дампа. Права проверяются на каждом маршруте, а не только на странице."));
  out.push(p("Цель я считаю достигнутой в границах текущего кода: PDF разбирается по страницам, текст лежит в document_page, видимость идёт через роли. Дальше по той же схеме логично научить загрузку типам dwg и dxf, которые CHECK уже разрешает, и отдельно решить, чем заполнять method = neural. Сейчас загрузка этого значения не пишет. На странице не хватает выбора проекта и вида при загрузке, из-за этого реестр с внутренним соединением по проекту такие файлы не показывает."));
  out.push(p("Для отдела такую базу можно брать за основу: схема и роли уже разделяют чертежи и счета, а новый вид документа добавляется строкой в справочник, без правки таблиц."));

  out.push(h1("Ссылка на репозиторий"));
  out.push(p("Код, миграции, Dockerfile, docker-compose.yml и README:"));
  out.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: 360, before: 200, after: 200 },
    children: [new ExternalHyperlink({
      link: "https://github.com/Sorryprod/kursBD",
      children: [run("https://github.com/Sorryprod/kursBD", { underline: true })],
    })],
  }));
  out.push(p("В корне репозитория каталоги app и migrations, файлы docker-compose.yml, Dockerfile, requirements.txt, .env.example, .dockerignore, .gitignore и README.md."));
  out.push(p("README описывает назначение системы, версии библиотек, порядок развёртывания, роли и демонстрационные учётные записи. Тестовые строки готовым дампом не лежат: их создают миграции 004 и 005 и генератор app.generate_data."));
  out.push(p("Пароли подключения в репозиторий не входят: приложение читает их из .env, образец имён переменных — файл .env.example. Каталог backups и дампы туда тоже не кладутся."));
  out.push(p("Эти исключения записаны в .gitignore: .env, backups/, .venv/, node_modules/, __pycache__, файлы kurs.db вместе с журналами shm и wal."));

  out.push(h1("Самостоятельность выполнения"));
  out.push(p("Работу я выполнил самостоятельно. При подготовке программного кода и текста записки я использовал ассистента на основе технологий искусственного интеллекта: с его помощью готовились черновики модулей, SQL-запросов, миграций и формулировки разделов. Все сторонние библиотеки перечислены в разделе 3.1 и в README, их версии зафиксированы в requirements.txt."));
  out.push(p("Каждый фрагмент я проверил запуском на стенде: миграции up и down, вход и права, загрузка PDF, пять отчётов в CSV и PDF, импорт CSV, резервная копия. Я могу объяснить назначение и принцип работы любого фрагмента кода и любого раздела записки."));

  out.push(h1("Список использованных источников"));
  const sources = [
    "Дейт, К. Дж. Введение в системы баз данных : пер. с англ. / К. Дж. Дейт. — 8-е изд. — Москва : Вильямс, 2005.",
    "Коннолли, Т. Базы данных. Проектирование, реализация и сопровождение. Теория и практика : пер. с англ. / Т. Коннолли, К. Бегг. — 3-е изд. — Москва : Вильямс, 2003.",
    "Гарсиа-Молина, Г. Системы баз данных. Полный курс : пер. с англ. / Г. Гарсиа-Молина, Дж. Ульман, Дж. Уидом. — Москва : Вильямс, 2003.",
    "Клеппман, М. Высоконагруженные приложения. Программирование, масштабирование, поддержка : пер. с англ. / М. Клеппман. — Санкт-Петербург : Питер, 2018.",
    "Моргунов, Е. П. PostgreSQL. Основы языка SQL : учебное пособие / Е. П. Моргунов. — Санкт-Петербург : БХВ-Петербург, 2018.",
    "Документация к PostgreSQL : официальный сайт. — URL: https://www.postgresql.org/docs/ (дата обращения: 09.12.2026).",
    "Документация к Postgres Pro : официальный сайт компании «Постгрес Профессиональный». — URL: https://postgrespro.ru/docs (дата обращения: 09.12.2026).",
    "FastAPI : документация. — URL: https://fastapi.tiangolo.com/ (дата обращения: 09.12.2026).",
    "Tortoise ORM : документация. — URL: https://tortoise.github.io/ (дата обращения: 09.12.2026).",
    "asyncpg : документация. — URL: https://magicstack.github.io/asyncpg/current/ (дата обращения: 09.12.2026).",
    "Docker Compose : документация. — URL: https://docs.docker.com/compose/ (дата обращения: 09.12.2026).",
    "pypdf : документация. — URL: https://pypdf.readthedocs.io/ (дата обращения: 09.12.2026).",
    "fpdf2 : документация. — URL: https://pyfpdf.github.io/fpdf2/ (дата обращения: 09.12.2026).",
    "bcrypt : документация. — URL: https://github.com/pyca/bcrypt (дата обращения: 09.12.2026).",
    "paramiko : документация. — URL: https://www.paramiko.org/ (дата обращения: 09.12.2026).",
  ];
  // URL длинные, по ширине строки они не растягиваются: список выравниваю по левому краю.
  sources.forEach((text, index) => {
    out.push(new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { line: 360, before: 0, after: 120 },
      indent: { left: 709, hanging: 709 },
      children: [run(`${index + 1}. ${text}`)],
    }));
  });

  out.push(h1("Приложение А. Скрипты базы"));
  out.push(p("Скрипты лежат в каталоге migrations репозитория https://github.com/Sorryprod/kursBD. Ниже приведён полный текст 001_tables.up.sql: все 17 таблиц в том порядке, в каком они создаются. Длинные строки перенесены по пробелам, для SQL это ничего не меняет."));
  out.push(p("001_tables.up.sql и 001_tables.down.sql — таблицы и их удаление. 002_indexes — 13 индексов. 003_routines — функции fn_document_markdown, fn_role_ids_for_text, fn_department_document_count и триггеры document_touch, document_status. 004_reference — роли, люди, отделы, проекты, контрагенты, виды и метки. 005_samples — два документа и связанные строки. Таблицу schema_migration создаёт app/migrate.py, не файл 001."));
  out.push(p("Порядок на пустой базе: python -m app.migrate. Откат последнего шага: python -m app.migrate down. Учебный объём: python -m app.generate_data."));
  out.push(...code(APPENDIX_SQL));
  return out;
}

const page = {
  size: { width: PAGE_W, height: PAGE_H },
  margin: MARGIN,
};

const doc = new Document({
  creator: "",
  title: "Пояснительная записка. Учёт и расшифровка технической документации",
  styles: {
    default: {
      document: { styles: undefined, run: { font: "Times New Roman", size: 28 } },
    },
    paragraphStyles: [
      {
        id: "Heading1",
        name: "Heading 1",
        basedOn: "Normal",
        next: "Normal",
        quickFormat: true,
        run: { font: "Times New Roman", size: 28, bold: true, color: "000000" },
        paragraph: { spacing: { before: 0, after: 240, line: 360 }, alignment: AlignmentType.CENTER, outlineLevel: 0 },
      },
      {
        id: "Heading2",
        name: "Heading 2",
        basedOn: "Normal",
        next: "Normal",
        quickFormat: true,
        run: { font: "Times New Roman", size: 28, bold: true, color: "000000" },
        paragraph: { spacing: { before: 280, after: 120, line: 360 }, outlineLevel: 1 },
      },
      {
        id: "Heading3",
        name: "Heading 3",
        basedOn: "Normal",
        next: "Normal",
        quickFormat: true,
        run: { font: "Times New Roman", size: 28, bold: true, color: "000000" },
        paragraph: { spacing: { before: 200, after: 80, line: 360 }, outlineLevel: 2 },
      },
      {
        id: "TOCHeading",
        name: "TOC Heading",
        basedOn: "Normal",
        run: { font: "Times New Roman", size: 28, bold: true, color: "000000" },
        paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 0, after: 200, line: 360 } },
      },
      {
        id: "TOC1",
        name: "toc 1",
        basedOn: "Normal",
        run: { font: "Times New Roman", size: 28, color: "000000" },
        paragraph: { spacing: { before: 0, after: 0, line: 240 } },
      },
      {
        id: "TOC2",
        name: "toc 2",
        basedOn: "Normal",
        run: { font: "Times New Roman", size: 28, color: "000000" },
        paragraph: { indent: { left: 420 }, spacing: { before: 0, after: 0, line: 240 } },
      },
      {
        id: "TOC3",
        name: "toc 3",
        basedOn: "Normal",
        run: { font: "Times New Roman", size: 28, color: "000000" },
        paragraph: { indent: { left: 840 }, spacing: { before: 0, after: 0, line: 240 } },
      },
    ],
  },
  features: { updateFields: true },
  sections: [
    {
      properties: { page },
      footers: { default: new Footer({ children: [new Paragraph("")] }) },
      children: titleChildren(),
    },
    {
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { ...page, pageNumbers: { start: 2 } },
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [run("", { size: 28 }), new TextRun({ children: [PageNumber.CURRENT], font: "Times New Roman", size: 28 })],
          })],
        }),
      },
      children: body(),
    },
  ],
});

Packer.toBuffer(doc).then((buffer) => {
  fs.writeFileSync(OUT, buffer);
  console.log(OUT, buffer.length);
}).catch((error) => {
  console.error(error);
  process.exit(1);
});
