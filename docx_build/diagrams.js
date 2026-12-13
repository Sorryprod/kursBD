// Генерация диаграмм курсовой в стиле ЛР №1 (чёрно-белые, Arial).
const fs = require('fs');
const { Resvg } = require('@resvg/resvg-js');
const OUT = __dirname + '/img';
fs.mkdirSync(OUT, { recursive: true });

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const tw = (s, size, bold) => s.length * size * (bold ? 0.62 : 0.56);
const T = (x, y, s, o = {}) =>
  `<text x="${x}" y="${y}" font-family="Arial" font-size="${o.size || 26}" ${o.bold ? 'font-weight="bold"' : ''} ${o.italic ? 'font-style="italic"' : ''} text-anchor="${o.anchor || 'middle'}" dominant-baseline="central">${esc(s)}</text>`;
const L = (x1, y1, x2, y2, o = {}) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="black" stroke-width="${o.w || 2}" ${o.dash ? 'stroke-dasharray="10,7"' : ''}/>`;
const R = (x, y, w, h, o = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx || 0}" fill="${o.fill || 'white'}" stroke="black" stroke-width="${o.w || 2}" ${o.dash ? 'stroke-dasharray="10,7"' : ''}/>`;

function save(name, w, h, body) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="white"/>${body}</svg>`;
  fs.writeFileSync(`${OUT}/${name}.svg`, svg);
  const png = new Resvg(svg, { fitTo: { mode: 'zoom', value: 1.6 }, font: { loadSystemFonts: true, defaultFontFamily: 'Arial' } }).render().asPng();
  fs.writeFileSync(`${OUT}/${name}.png`, png);
  console.log(name, w, h);
}

// Наконечник UML: пустой треугольник в точке (x2,y2), направленный по линии.
function hollowArrow(x1, y1, x2, y2, len = 30, half = 13) {
  const a = Math.atan2(y2 - y1, x2 - x1), c = Math.cos(a), s = Math.sin(a);
  const bx = x2 - len * c, by = y2 - len * s;
  return L(x1, y1, bx, by) +
    `<polygon points="${x2},${y2} ${bx - half * s},${by + half * c} ${bx + half * s},${by - half * c}" fill="white" stroke="black" stroke-width="2"/>`;
}
// Открытая стрелка (сообщение) или залитая (синхронный вызов).
function arrowHead(x1, y1, x2, y2, filled) {
  const a = Math.atan2(y2 - y1, x2 - x1), c = Math.cos(a), s = Math.sin(a), len = 18, half = 8;
  const bx = x2 - len * c, by = y2 - len * s;
  const p1 = `${bx - half * s},${by + half * c}`, p2 = `${bx + half * s},${by - half * c}`;
  return filled
    ? `<polygon points="${x2},${y2} ${p1} ${p2}" fill="black"/>`
    : `<polyline points="${p1} ${x2},${y2} ${p2}" fill="none" stroke="black" stroke-width="2"/>`;
}

// Точка на границе прямоугольника по направлению к (tx,ty).
function clip(b, tx, ty) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = tx - cx, dy = ty - cy;
  const k = Math.min(Math.abs(b.w / 2 / (dx || 1e-9)), Math.abs(b.h / 2 / (dy || 1e-9)));
  return [cx + dx * k, cy + dy * k];
}

// ============ Рис. 1. ER-диаграмма Чена ============
(function chen() {
  let lines = '', shapes = '';
  const ent = (x, y, name) => { shapes += R(x - 140, y - 42, 280, 84) + T(x, y, name, { size: 30 }); return [x, y]; };
  const rel = (x, y, name, w = 220) => { shapes += `<polygon points="${x - w / 2},${y} ${x},${y - 60} ${x + w / 2},${y} ${x},${y + 60}" fill="white" stroke="black" stroke-width="2"/>` + T(x, y, name, { size: 24 }); return [x, y]; };
  const attr = (from, x, y, name) => { const w = tw(name, 26) + 50; lines += L(from[0], from[1], x, y); shapes += `<ellipse cx="${x}" cy="${y}" rx="${w / 2}" ry="36" fill="white" stroke="black" stroke-width="2"/>` + T(x, y, name); };
  const link = (a, b) => { lines += L(a[0], a[1], b[0], b[1]); };
  const card = (x, y, s) => { shapes += T(x, y, s, { size: 32, bold: true }); };

  const U = ent(420, 430, 'Пользователь');
  const Ro = ent(1650, 430, 'Роль');
  const D = ent(420, 1020, 'Документ');
  const P = ent(1300, 1380, 'Страница');

  const has = rel(1035, 430, 'Имеет');
  const upl = rel(420, 725, 'Загрузил');
  const acc = rel(1150, 840, 'Доступен', 240);
  const con = rel(840, 1380, 'Содержит', 240);

  link(U, has); link(has, Ro); link(U, upl); link(upl, D);
  link(D, acc); link(acc, Ro); link(D, con); link(con, P);

  card(600, 400, 'M'); card(1490, 400, 'N');
  card(455, 505, '1'); card(455, 950, 'M');
  card(600, 960, 'M'); card(1470, 525, 'N');
  card(478, 1112, '1'); card(1110, 1350, 'M');

  attr(U, 180, 140, 'ID_пользователя');
  attr(U, 440, 110, 'Логин');
  attr(U, 760, 190, 'Хеш_пароля');
  attr(U, 120, 330, 'ФИО');

  attr(Ro, 1360, 150, 'ID_роли');
  attr(Ro, 1690, 100, 'Название');
  attr(Ro, 1960, 220, 'Описание');
  attr(Ro, 1930, 640, 'Ключевые_слова');
  attr(Ro, 1600, 690, 'Админ');

  attr(acc, 1150, 1010, 'Источник');

  attr(D, 160, 850, 'ID_документа');
  attr(D, 120, 1180, 'Имя_файла');
  attr(D, 190, 1320, 'Тип_файла');
  attr(D, 470, 1300, 'Статус');
  attr(D, 760, 1180, 'Дата_загрузки');

  attr(P, 1180, 1620, 'ID_страницы');
  attr(P, 1480, 1660, 'Номер');
  attr(P, 1780, 1560, 'Вид_страницы');
  attr(P, 1860, 1380, 'Способ');
  attr(P, 1720, 1200, 'Markdown');

  save('fig1_chen', 2140, 1720, lines + shapes);
})();

// ============ Блоки таблиц (IDEF1X и физическая схема) ============
// rows: [{t, pk}] ; sep - линии между неключевыми строками (как на рис. 2 ЛР №1)
function block(b, title, rows, sep) {
  const H = 64, RH = 54;
  let s = '';
  const pk = rows.filter(r => r.pk), other = rows.filter(r => !r.pk);
  b.h = H + pk.length * RH + other.length * RH + (other.length ? 0 : 0);
  s += R(b.x, b.y, b.w, b.h);
  s += `<rect x="${b.x + 14}" y="${b.y + 22}" width="20" height="20" fill="white" stroke="#555" stroke-width="1.5"/>` + L(b.x + 18, b.y + 32, b.x + 30, b.y + 32, { w: 1.5 });
  s += T(b.x + b.w / 2, b.y + H / 2, title, { size: 30, bold: true });
  let y = b.y + H;
  s += L(b.x, y, b.x + b.w, y);
  pk.forEach((r, i) => {
    s += T(b.anchorLeft ? b.x + 20 : b.x + b.w / 2, y + RH / 2, r.t, { size: 26, bold: true, anchor: b.anchorLeft ? 'start' : 'middle' });
    y += RH; s += L(b.x, y, b.x + b.w, y);
  });
  other.forEach((r, i) => {
    s += T(b.x + 20, y + RH / 2, r.t, { size: 26, anchor: 'start' });
    y += RH; if (sep && i < other.length - 1) s += L(b.x, y, b.x + b.w, y);
  });
  return s;
}
function relArrow(a, b) {
  const [x1, y1] = clip(a, b.x + b.w / 2, b.y + b.h / 2);
  const [x2, y2] = clip(b, a.x + a.w / 2, a.y + a.h / 2);
  return hollowArrow(x1, y1, x2, y2);
}

function schema(name, physical) {
  const pk = t => ({ t, pk: true }), c = t => ({ t });
  const B = {
    U:  { x: 60,   y: 50,  w: physical ? 560 : 440 },
    UR: { x: 760,  y: 130, w: physical ? 440 : 470 },
    Ro: { x: 1360, y: 50,  w: physical ? 600 : 470 },
    D:  { x: 230,  y: 620, w: physical ? 580 : 470 },
    DR: { x: 1260, y: 640, w: physical ? 600 : 470 },
    P:  { x: 760,  y: 1140, w: physical ? 520 : 470 },
  };
  const data = physical ? {
    U:  ['app_user', [pk('id: SERIAL'), c('login: VARCHAR(50)'), c('password_hash: VARCHAR(100)'), c('full_name: VARCHAR(100)')]],
    UR: ['user_role', [pk('user_id: INT'), pk('role_id: INT')]],
    Ro: ['role', [pk('id: SERIAL'), c('name: VARCHAR(50)'), c('description: TEXT'), c('keywords: TEXT'), c('is_admin: BOOLEAN')]],
    D:  ['document', [pk('id: SERIAL'), c('file_name: VARCHAR(255)'), c('file_type: VARCHAR(3)'), c('status: VARCHAR(10)'), c('uploaded_by: INT'), c('uploaded_at: TIMESTAMP')]],
    DR: ['document_role', [pk('document_id: INT'), pk('role_id: INT'), c('source: VARCHAR(6)')]],
    P:  ['document_page', [pk('id: SERIAL'), c('document_id: INT'), c('page_no: INT'), c('page_kind: VARCHAR(10)'), c('method: VARCHAR(6)'), c('markdown: TEXT')]],
  } : {
    U:  ['Пользователь', [pk('ID_пользователя'), c('Логин'), c('Хеш_пароля'), c('ФИО')]],
    UR: ['Роль_пользователя', [pk('ID_пользователя (FK)'), pk('ID_роли (FK)')]],
    Ro: ['Роль', [pk('ID_роли'), c('Название'), c('Описание'), c('Ключевые_слова'), c('Админ')]],
    D:  ['Документ', [pk('ID_документа'), c('ID_пользователя (FK)'), c('Имя_файла'), c('Тип_файла'), c('Статус'), c('Дата_загрузки')]],
    DR: ['Доступ_к_документу', [pk('ID_документа (FK)'), pk('ID_роли (FK)'), c('Источник')]],
    P:  ['Страница_документа', [pk('ID_страницы'), c('ID_документа (FK)'), c('Номер'), c('Вид_страницы'), c('Способ'), c('Markdown')]],
  };
  let body = '';
  for (const k in B) { if (physical) B[k].anchorLeft = true; body += block(B[k], data[k][0], data[k][1], !physical); }
  let arrows = relArrow(B.U, B.UR) + relArrow(B.Ro, B.UR) + relArrow(B.U, B.D) +
               relArrow(B.D, B.DR) + relArrow(B.Ro, B.DR) + relArrow(B.D, B.P);
  save(name, 2020, B.P.y + B.P.h + 50, arrows + body);
}
schema('fig2_idef1x', false);
schema('fig3_physical', true);

// ============ Рис. 4. UML-диаграмма деятельности ============
(function activity() {
  let s = '';
  const W = 1900, cx = 1050;
  const act = (x, y, text, w = 460, h = 76) => { s += R(x - w / 2, y - h / 2, w, h, { rx: 30 }); text.split('\n').forEach((t, i, a) => s += T(x, y + (i - (a.length - 1) / 2) * 30, t, { size: 25 })); return { x, y, w, h }; };
  const dec = (x, y, w = 60) => { s += `<polygon points="${x - w / 2},${y} ${x},${y - w / 2} ${x + w / 2},${y} ${x},${y + w / 2}" fill="white" stroke="black" stroke-width="2"/>`; return { x, y, w, h: w }; };
  const obj = (x, y, text) => { const w = tw(text, 24) + 50; s += R(x - w / 2, y - 30, w, 60) + `<text x="${x}" y="${y}" font-family="Arial" font-size="24" text-anchor="middle" dominant-baseline="central" text-decoration="underline">${esc(text)}</text>`; return { x, y, w, h: 60 }; };
  const arr = pts => { for (let i = 0; i < pts.length - 2; i++) s += L(...pts[i], ...pts[i + 1]); const [a, b] = pts.slice(-2); s += L(...a, ...b) + arrowHead(...a, ...b, false); };
  const dash = (a, b) => { s += L(...a, ...b, { dash: true }) + arrowHead(...a, ...b, false); };
  const guard = (x, y, t, anchor = 'start') => { s += T(x, y, t, { size: 22, anchor }); };

  s += `<circle cx="${cx}" cy="50" r="22" fill="black"/>`;
  const a1 = act(cx, 150, 'Ввести логин и пароль');
  const d1 = dec(cx, 270);
  arr([[cx, 72], [cx, 112]]); arr([[cx, 188], [cx, 240]]);
  // неверный пароль - назад
  arr([[cx - 30, 270], [cx - 380, 270], [cx - 380, 150], [cx - 230, 150]]);
  guard(cx - 360, 245, '[пароль неверный]');
  guard(cx + 14, 318, '[вход выполнен]');
  const a2 = act(cx, 400, 'Загрузить файл PDF / DWG / DXF', 520);
  arr([[cx, 300], [cx, 362]]);
  const o1 = obj(cx + 520, 400, 'document');
  dash([cx + 260, 400], [o1.x - o1.w / 2, 400]);
  const d2 = dec(cx, 520);
  arr([[cx, 438], [cx, 490]]);
  guard(cx + 40, 498, '');
  // DWG/DXF
  const aV0 = act(cx + 520, 640, 'Векторы кодом (ezdxf)', 420);
  arr([[cx + 30, 520], [cx + 520, 520], [cx + 520, 602]]);
  guard(cx + 60, 497, '[DWG / DXF]');
  // PDF
  const aP = act(cx - 380, 640, 'Взять очередную\nстраницу PDF', 360, 90);
  arr([[cx - 30, 520], [cx - 380, 520], [cx - 380, 595]]);
  guard(cx - 60, 497, '[PDF]', 'end');
  const d3 = dec(cx - 380, 780);
  arr([[cx - 380, 685], [cx - 380, 750]]);
  const xT = cx - 760, xV = cx - 380, xN = cx;
  const aT = act(xT + 60, 920, 'Текст и таблицы\nкодом (PyMuPDF)', 330, 90);
  const aV = act(xV, 920, 'Векторы кодом\n(get_drawings)', 300, 90);
  const aN = act(xN + 40, 920, 'Распознать\nнейросетью Gemma 4', 340, 90);
  arr([[cx - 410, 780], [xT + 60, 780], [xT + 60, 875]]);
  arr([[cx - 380, 810], [xV, 875]]);
  arr([[cx - 350, 780], [xN + 40, 780], [xN + 40, 875]]);
  guard(xT + 70, 755, '[текст]');
  guard(xV + 12, 842, '[чертёж]');
  guard(xN + 50, 755, '[картинка]');
  // слияние
  const m = dec(cx - 380, 1060);
  arr([[xT + 60, 965], [xT + 60, 1060], [cx - 410, 1060]]);
  arr([[xV, 965], [xV, 1030]]);
  arr([[xN + 40, 965], [xN + 40, 1060], [cx - 350, 1060]]);
  const aS = act(cx - 380, 1170, 'Сохранить Markdown\nстраницы', 360, 90);
  arr([[cx - 380, 1090], [cx - 380, 1125]]);
  const o2 = obj(cx - 380 - 380, 1170, 'document_page');
  dash([cx - 560, 1170], [o2.x + o2.w / 2, 1170]);
  const d4 = dec(cx - 380, 1290);
  arr([[cx - 380, 1215], [cx - 380, 1260]]);
  // есть ещё страницы - назад к «Взять очередную страницу»
  arr([[cx - 410, 1290], [cx - 960, 1290], [cx - 960, 640], [cx - 560, 640]]);
  guard(cx - 940, 1265, '[есть ещё страницы]');
  // DWG тоже сохраняет страницу
  arr([[cx + 520, 685], [cx + 520, 1170], [cx - 200, 1170]]);
  // слияние перед подбором ролей
  arr([[cx - 380, 1320], [cx - 380, 1400], [cx, 1400], [cx, 1440]]);
  guard(cx - 370, 1352, '[страницы закончились]');
  const aR = act(cx, 1480, 'Gemma подбирает роли\nпо описаниям', 420, 90);
  const d5 = dec(cx, 1600);
  arr([[cx, 1525], [cx, 1570]]);
  const aK = act(cx + 520, 1720, 'Роль по ключевым словам\nили вручную (админ)', 440, 90);
  arr([[cx + 30, 1600], [cx + 520, 1600], [cx + 520, 1675]]);
  guard(cx + 60, 1577, '[не справилась]');
  const aA = act(cx, 1720, 'Назначить роли\n(source = auto)', 360, 90);
  arr([[cx, 1630], [cx, 1675]]);
  guard(cx + 14, 1648, '[роли найдены]');
  const o3 = obj(cx - 520, 1720, 'document_role');
  dash([cx - 180, 1720], [o3.x + o3.w / 2, 1720]);
  const aL = act(cx, 1860, 'Пользователь видит документ\nсвоей роли и скачивает .md', 500, 90);
  arr([[cx, 1765], [cx, 1815]]);
  arr([[cx + 520, 1765], [cx + 520, 1860], [cx + 250, 1860]]);
  arr([[cx, 1905], [cx, 1955]]);
  s += `<circle cx="${cx}" cy="1983" r="26" fill="white" stroke="black" stroke-width="3"/><circle cx="${cx}" cy="1983" r="16" fill="black"/>`;
  save('fig4_activity', W, 2040, s);
})();

// ============ Рис. 5. UML-диаграмма последовательности ============
(function sequence() {
  let s = '', top = '';
  const cols = { U: 150, A: 560, P: 960, G: 1340, D: 1740 };
  const names = { U: 'Пользователь', A: 'Приложение\n(FastAPI)', P: 'Обработчик\n(PyMuPDF / ezdxf)', G: 'Gemma 4\n(HuggingFace)', D: 'PostgreSQL' };
  const W = 1920;
  // заголовки линий жизни
  for (const k in cols) {
    const x = cols[k];
    if (k === 'U') {
      top += `<circle cx="${x}" cy="40" r="18" fill="white" stroke="black" stroke-width="2"/>` + L(x, 58, x, 100) + L(x - 30, 72, x + 30, 72) + L(x, 100, x - 24, 132) + L(x, 100, x + 24, 132) + T(x, 158, 'Пользователь', { size: 24 });
    } else {
      const lines = names[k].split('\n'), w = 300;
      top += R(x - w / 2, 50, w, 100);
      lines.forEach((t, i) => top += T(x, 100 + (i - (lines.length - 1) / 2) * 30, t, { size: 24, bold: i === 0 }));
    }
  }
  let y = 230;
  const msgs = [];
  const msg = (a, b, text, reply) => {
    const x1 = cols[a], x2 = cols[b], dir = Math.sign(x2 - x1);
    s += L(x1, y, x2 - dir * 2, y, { dash: reply }) + arrowHead(x1, y, x2, y, !reply);
    const lw = tw(text, 21) + 10;
    s += `<rect x="${(x1 + x2) / 2 - lw / 2}" y="${y - 33}" width="${lw}" height="28" fill="white"/>` + T((x1 + x2) / 2, y - 18, text, { size: 21 });
    y += 62;
  };
  const self = (a, text) => {
    const x = cols[a];
    s += `<polyline points="${x},${y - 10} ${x + 60},${y - 10} ${x + 60},${y + 20} ${x + 4},${y + 20}" fill="none" stroke="black" stroke-width="2"/>` + arrowHead(x + 60, y + 20, x, y + 20, true);
    s += T(x + 75, y + 5, text, { size: 21, anchor: 'start' });
    y += 62;
  };
  const frames = [];
  const frame = (kind, cond, x1, x2) => { const f = { kind, cond, x1, x2, y0: y - 10, seps: [] }; frames.push(f); y += 64; return f; };
  const sep = (f, cond) => { f.seps.push({ y: y - 22, cond }); y += 40; };
  const end = f => { f.y1 = y - 22; y += 20; };
  const section = t => { s += T(30, y - 4, t, { size: 22, italic: true, anchor: 'start' }); y += 56; };

  section('1. Вход');
  msg('U', 'A', 'логин, пароль');
  msg('A', 'D', 'SELECT id, password_hash FROM app_user');
  msg('D', 'A', 'id, password_hash', true);
  self('A', 'сверить хеш пароля');
  msg('A', 'U', 'вход выполнен, роли пользователя', true);
  section('2. Загрузка и расшифровка');
  msg('U', 'A', 'файл PDF / DWG');
  msg('A', 'D', "INSERT INTO document (status = 'processing')");
  const loop = frame('loop', '[для каждой страницы]', 380, 1880);
  msg('A', 'P', 'разобрать страницу');
  const alt = frame('alt', '[есть текст или векторы]', 400, 1520);
  msg('P', 'A', "Markdown (method = 'code')", true);
  sep(alt, '[картинка / скан]');
  msg('A', 'G', 'изображение страницы');
  msg('G', 'A', "Markdown (method = 'neural')", true);
  end(alt);
  msg('A', 'D', 'INSERT INTO document_page');
  end(loop);
  msg('A', 'G', 'текст документа + описания ролей');
  msg('G', 'A', 'подходящие роли', true);
  msg('A', 'D', "INSERT INTO document_role (source = 'auto')");
  msg('A', 'D', "UPDATE document SET status = 'done'");
  msg('A', 'U', 'документ обработан', true);
  section('3. Просмотр и скачивание');
  msg('U', 'A', 'мои документы');
  msg('A', 'D', 'SELECT … JOIN document_role JOIN user_role');
  msg('D', 'A', 'список документов', true);
  msg('A', 'U', 'список документов', true);
  msg('U', 'A', 'скачать .md');
  msg('A', 'D', 'SELECT string_agg(markdown ORDER BY page_no)');
  msg('D', 'A', 'текст .md', true);
  msg('A', 'U', 'файл .md', true);

  const H = y + 30;
  let life = '';
  for (const k in cols) life += L(cols[k], k === 'U' ? 175 : 150, cols[k], H - 20, { dash: true, w: 1.5 });
  let fr = '';
  for (const f of frames) {
    fr += R(f.x1, f.y0, f.x2 - f.x1, f.y1 - f.y0, { fill: 'none', w: 1.8 });
    const lw = tw(f.kind, 22, true) + 26;
    fr += `<polygon points="${f.x1},${f.y0} ${f.x1 + lw},${f.y0} ${f.x1 + lw},${f.y0 + 22} ${f.x1 + lw - 12},${f.y0 + 34} ${f.x1},${f.y0 + 34}" fill="white" stroke="black" stroke-width="1.8"/>`;
    fr += T(f.x1 + 10, f.y0 + 17, f.kind, { size: 22, bold: true, anchor: 'start' });
    fr += T(f.x1 + lw + 12, f.y0 + 17, f.cond, { size: 21, anchor: 'start' });
    for (const sp of f.seps) fr += L(f.x1, sp.y, f.x2, sp.y, { dash: true, w: 1.8 }) + T(f.x1 + 12, sp.y + 17, sp.cond, { size: 21, anchor: 'start' });
  }
  save('fig5_sequence', W, H, life + fr + top + s);
})();
