// Собирает docx курсовой из отчёта ЛР №1: титульник и стили остаются, тело заменяется.
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, 'kurs_docx');   // распакованная копия ЛР №1
const IMG = path.join(__dirname, 'img');
const docPath = path.join(DIR, 'word/document.xml');
const x = fs.readFileSync(docPath, 'utf8');

const paras = x.match(/<w:p[ >][\s\S]*?<\/w:p>/g);
const head = x.slice(0, x.indexOf(paras[0]));
const sect = x.slice(x.lastIndexOf('<w:sectPr'));

// ---- титульник: первые 38 абзацев, меняем название работы ----

// ---- помощники ----
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const runs = s => s.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(p =>
  p.startsWith('**') ? `<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${esc(p.slice(2, -2))}</w:t></w:r>`
                     : `<w:r><w:t xml:space="preserve">${esc(p)}</w:t></w:r>`).join('');
const P = s => `<w:p><w:pPr><w:ind w:firstLine="708"/></w:pPr>${runs(s)}</w:p>`;
const H = s => `<w:p><w:pPr><w:pStyle w:val="1"/></w:pPr><w:r><w:t xml:space="preserve">${esc(s)}</w:t></w:r></w:p>`;
const CAP = s => `<w:p><w:pPr><w:pStyle w:val="a5"/><w:rPr><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:pPr><w:r><w:rPr><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr><w:t xml:space="preserve">${esc(s)}</w:t></w:r></w:p>`;

const images = [];
let picId = 10;
function PIC(file, maxH = 9000000) {
  const buf = fs.readFileSync(path.join(IMG, file));
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  let cx = 5760720, cy = Math.round(cx * h / w);
  if (cy > maxH) { cx = Math.round(cx * maxH / cy); cy = maxH; }
  const n = images.length + 1, rid = `rIdK${n}`, name = `kurs${n}.png`;
  images.push({ rid, name, buf });
  const id = picId++;
  return `<w:p><w:pPr><w:keepNext/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:noProof/></w:rPr><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${id}" name="Picture ${id}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

// ---- таблица в стиле табл. 1 ЛР №1 ----
const WID = [2100, 2500, 1900, 2860];
const SZ = '<w:sz w:val="22"/><w:szCs w:val="22"/>';
const BRD = '<w:tcBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="B9B7A8"/><w:left w:val="single" w:sz="4" w:space="0" w:color="B9B7A8"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="B9B7A8"/><w:right w:val="single" w:sz="4" w:space="0" w:color="B9B7A8"/></w:tcBorders>';
const MAR = '<w:tcMar><w:top w:w="60" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar>';
const cell = (i, inner, extra = '', align = 'left') =>
  `<w:tc><w:tcPr><w:tcW w:w="${WID[i]}" w:type="dxa"/>${extra}${BRD}${MAR}${i === 0 ? '<w:vAlign w:val="center"/>' : ''}</w:tcPr><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="${align}"/></w:pPr>${inner}</w:p></w:tc>`;
const r = (t, rpr = '') => t ? `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>` : '';
function TABLE(groups) {
  const hdr = ['Таблица', 'Столбец', 'Тип данных', 'Описание / связь'].map((h, i) =>
    `<w:tc><w:tcPr><w:tcW w:w="${WID[i]}" w:type="dxa"/>${BRD}<w:shd w:val="clear" w:color="auto" w:fill="F1F0E6"/>${MAR}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${r(h, '<w:b/><w:sz w:val="22"/><w:szCs w:val="22"/>')}</w:p></w:tc>`).join('');
  let rows = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${hdr}</w:tr>`;
  for (const [table, cols] of groups) {
    cols.forEach(([col, type, desc], k) => {
      const key = /^(PK|FK)/.test(col);
      const first = k === 0
        ? cell(0, r(table, '<w:b/>' + SZ), '<w:vMerge w:val="restart"/>', 'center')
        : cell(0, '', '<w:vMerge/>', 'center');
      rows += `<w:tr><w:trPr><w:cantSplit/></w:trPr>${first}${cell(1, r(col, (key ? '<w:b/>' : '') + SZ))}${cell(2, r(type, SZ))}${cell(3, r(desc, SZ))}</w:tr>`;
    });
  }
  return `<w:tbl><w:tblPr><w:tblStyle w:val="GridTable"/><w:tblW w:w="9360" w:type="dxa"/><w:tblInd w:w="120" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${WID.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>`;
}

// ---- код в стиле ЛР №2: Consolas на сером фоне, строка = абзац ----
const CODE_RPR = '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Courier New"/><w:color w:val="000000"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="en-US"/>';
function CODE(text) {
  const lines = text.replace(/\s+$/, '').split('\n');
  return lines.map((ln, i) => {
    const last = i === lines.length - 1;
    return `<w:p><w:pPr>${last || !ln.trim() ? '' : '<w:keepNext/>'}<w:shd w:val="clear" w:color="auto" w:fill="E7E6E6"/><w:spacing w:after="${last ? 200 : 0}" w:line="240" w:lineRule="auto"/><w:jc w:val="left"/></w:pPr><w:r><w:rPr>${CODE_RPR}</w:rPr><w:t xml:space="preserve">${esc(ln) || ' '}</w:t></w:r></w:p>`;
  }).join('');
}

// ---- тело ----
const body = [
  H('1. Диаграмма «сущность - связь» в нотации Чена'),
  P('Прямоугольники - сущности, ромбы - связи, эллипсы - атрибуты. Пользователь и Роль связаны «многие-ко-многим» (M:N): у пользователя может быть несколько ролей. Пользователь загружает много документов (1:M), документ состоит из многих страниц (1:M). Документ и Роль связаны M:N через связь «Доступен», у которой свой атрибут «Источник»: роль подобрала нейросеть (auto) или назначил админ (manual).'),
  PIC('fig1_chen.png'),
  CAP('Рис. 1. Диаграмма «сущность - связь» в нотации Чена.'),

  H('2. Схема базы данных в нотации IDEF1X'),
  P('Первичные ключи вынесены наверх блока, внешние ключи помечены (FK). Стрелка идёт от главной таблицы к подчинённой. Связи M:N разбиты через связующие таблицы «Роль_пользователя» и «Доступ_к_документу» с составным первичным ключом из двух FK.'),
  PIC('fig2_idef1x.png'),
  CAP('Рис. 2. Схема базы данных в нотации IDEF1X.'),

  H('3. Схема структуры базы данных'),
  P('Те же таблицы с настоящими именами столбцов и типами PostgreSQL.'),
  PIC('fig3_physical.png'),
  CAP('Рис. 3. Схема структуры базы данных.'),

  H('4. UML-диаграмма деятельности'),
  P('Путь документа от загрузки до скачивания. PDF разбирается постранично: текст и векторы - кодом, картинка - нейросетью Gemma 4. DWG/DXF сразу разбирается кодом (ezdxf). Каждая страница сохраняется в document_page. Затем Gemma подбирает роли и пишет их в document_role, если не справилась - роль ставится по ключевым словам или вручную админом. Пунктирные стрелки показывают, в какую таблицу пишет шаг.'),
  PIC('fig4_activity.png', 8200000),
  CAP('Рис. 4. UML-диаграмма деятельности: обработка документа.'),

  H('5. UML-диаграмма последовательности'),
  P('Какие запросы приложение отправляет в базу данных. Сплошная стрелка - запрос, пунктирная - ответ. Блок loop повторяется для каждой страницы, блок alt выбирает способ расшифровки. Документы пользователя ищутся по цепочке document - document_role - user_role, итоговый .md собирается через string_agg по номерам страниц.'),
  PIC('fig5_sequence.png', 8200000),
  CAP('Рис. 5. UML-диаграмма последовательности: вход, загрузка и скачивание документа.'),

  H('6. Описание столбцов таблиц').replace('<w:pPr>', '<w:pPr><w:pageBreakBefore/>'),
  TABLE([
    ['app_user', [
      ['PK id', 'SERIAL', 'Уникальный идентификатор пользователя'],
      ['login', 'VARCHAR(50)', 'Логин для входа, UNIQUE'],
      ['password_hash', 'VARCHAR(100)', 'Хеш пароля (bcrypt), открытый пароль не хранится'],
      ['full_name', 'VARCHAR(100)', 'ФИО пользователя'],
    ]],
    ['role', [
      ['PK id', 'SERIAL', 'Уникальный идентификатор роли'],
      ['name', 'VARCHAR(50)', 'Название роли, UNIQUE'],
      ['description', 'TEXT', 'Описание роли - по нему Gemma подбирает роли документу'],
      ['keywords', 'TEXT', 'Ключевые слова через запятую - запасной способ подбора'],
      ['is_admin', 'BOOLEAN', 'TRUE только у роли admin'],
    ]],
    ['user_role', [
      ['PK, FK user_id', 'INT', 'app_user (1) - user_role (M)'],
      ['PK, FK role_id', 'INT', 'role (1) - user_role (M)'],
    ]],
    ['document', [
      ['PK id', 'SERIAL', 'Уникальный идентификатор документа'],
      ['file_name', 'VARCHAR(255)', 'Имя загруженного файла'],
      ['file_type', 'VARCHAR(3)', 'pdf / dwg / dxf'],
      ['status', 'VARCHAR(10)', 'uploaded / processing / done / error'],
      ['FK uploaded_by', 'INT', 'app_user (1) - document (M)'],
      ['uploaded_at', 'TIMESTAMP', 'Дата и время загрузки, по умолчанию now()'],
    ]],
    ['document_page', [
      ['PK id', 'SERIAL', 'Уникальный идентификатор страницы'],
      ['FK document_id', 'INT', 'document (1) - document_page (M)'],
      ['page_no', 'INT', 'Номер страницы, пара (document_id, page_no) уникальна'],
      ['page_kind', 'VARCHAR(10)', 'text / vector / raster'],
      ['method', 'VARCHAR(6)', 'code - разобрано кодом, neural - нейросетью'],
      ['markdown', 'TEXT', 'Расшифровка страницы в Markdown'],
    ]],
    ['document_role', [
      ['PK, FK document_id', 'INT', 'document (1) - document_role (M)'],
      ['PK, FK role_id', 'INT', 'role (1) - document_role (M)'],
      ['source', 'VARCHAR(6)', 'auto - нейросеть, manual - админ'],
    ]],
  ]),
  CAP('Табл. 1. Описание столбцов таблиц базы данных.'),

  H('7. Создание таблиц'),
  P('Сначала создаются главные таблицы (app_user, role), затем зависимые, так как внешний ключ не может ссылаться на ещё не созданную таблицу. ON DELETE CASCADE удаляет страницы и связи вместе с документом, пользователем или ролью.'),
  CODE(fs.readFileSync(path.join(__dirname, 'create.sql'), 'utf8')),
];

fs.writeFileSync(docPath, head + body.join('') + sect);

// картинки и связи
const relsPath = path.join(DIR, 'word/_rels/document.xml.rels');
let rels = fs.readFileSync(relsPath, 'utf8');
for (const im of images) {
  fs.writeFileSync(path.join(DIR, 'word/media', im.name), im.buf);
  rels = rels.replace('</Relationships>', `<Relationship Id="${im.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${im.name}"/></Relationships>`);
}
// старые рисунки ЛР №1 больше не нужны (титульник тоже убран)
for (const n of [1, 2, 3, 4]) {
  fs.rmSync(path.join(DIR, `word/media/image${n}.png`));
  rels = rels.replace(new RegExp(`<Relationship Id="[^"]+" Type="[^"]+/image" Target="media/image${n}.png"/>`), '');
}
fs.writeFileSync(relsPath, rels);
console.log('ok, images:', images.length);
