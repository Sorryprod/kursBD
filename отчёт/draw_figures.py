# -*- coding: utf-8 -*-
"""Чёрно-белые рисунки пояснительной записки. Координаты в пикселях."""

from pathlib import Path
import math

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent / "img"
OUT.mkdir(parents=True, exist_ok=True)

ARIAL = r"C:\Windows\Fonts\arial.ttf"
ARIAL_BOLD = r"C:\Windows\Fonts\arialbd.ttf"


def font(size, bold=False):
    return ImageFont.truetype(ARIAL_BOLD if bold else ARIAL, size)


def wrap(draw, text, face, max_w):
    words = text.split()
    lines = []
    cur = ""
    for word in words:
        trial = word if not cur else cur + " " + word
        if draw.textlength(trial, font=face) <= max_w:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines or [""]


def text_in_box(draw, box, lines, face, fill="black"):
    x, y, w, h = box
    heights = []
    for line in lines:
        bbox = draw.textbbox((0, 0), line, font=face)
        heights.append(bbox[3] - bbox[1])
    gap = 4
    total = sum(heights) + gap * (len(lines) - 1)
    top = y + (h - total) / 2
    for line, lh in zip(lines, heights):
        tw = draw.textlength(line, font=face)
        draw.text((x + (w - tw) / 2, top), line, font=face, fill=fill)
        top += lh + gap


def rect(draw, box, width=2):
    x, y, w, h = box
    draw.rectangle((x, y, x + w, y + h), outline="black", fill="white", width=width)


def center_of(box):
    x, y, w, h = box
    return (x + w / 2, y + h / 2)


def edge_point(box, toward):
    x, y, w, h = box
    cx, cy = center_of(box)
    dx = toward[0] - cx
    dy = toward[1] - cy
    if abs(dx) < 1e-6 and abs(dy) < 1e-6:
        return cx, cy
    sx = (w / 2) / abs(dx) if abs(dx) > 1e-6 else 1e9
    sy = (h / 2) / abs(dy) if abs(dy) > 1e-6 else 1e9
    scale = min(sx, sy)
    return cx + dx * scale, cy + dy * scale


def line(draw, a, b, width=2):
    draw.line((a[0], a[1], b[0], b[1]), fill="black", width=width)


def diamond(draw, center, w, h):
    cx, cy = center
    pts = [(cx, cy - h / 2), (cx + w / 2, cy), (cx, cy + h / 2), (cx - w / 2, cy)]
    draw.polygon(pts, outline="black", fill="white")
    return pts


def diamond_box(center, w, h):
    cx, cy = center
    return (cx - w / 2, cy - h / 2, w, h)


def label_near(draw, xy, text, face, anchor="mm"):
    draw.text(xy, text, font=face, fill="black", anchor=anchor)


def save(im, name):
    path = OUT / name
    im.save(path, "PNG")
    print(name, im.size)


def draw_flow():
    w, h = 1100, 1560
    im = Image.new("RGB", (w, h), "white")
    d = ImageDraw.Draw(im)
    title_f = font(28, True)
    body_f = font(24)
    small_f = font(20)

    def box(x, y, bw, bh, text, face=body_f):
        rect(d, (x, y, bw, bh), 3)
        lines = wrap(d, text, face, bw - 24)
        text_in_box(d, (x, y, bw, bh), lines, face)
        return (x, y, bw, bh)

    def dia(cx, cy, text):
        dw, dh = 520, 130
        diamond(d, (cx, cy), dw, dh)
        lines = wrap(d, text, body_f, dw - 160)
        text_in_box(d, diamond_box((cx, cy), dw - 80, dh - 20), lines, body_f)
        return (cx - dw / 2, cy - dh / 2, dw, dh)

    cx = 620
    bw, bh = 640, 78
    x = cx - bw / 2

    b1 = box(x, 30, bw, bh, "Вход: логин и пароль")
    b2 = box(x, 160, bw, bh, "Загрузка файла PDF, не больше 15 МБ")
    d1 = dia(cx, 340, "Файл принят?")
    b_err = box(40, 300, 250, 90, "Отказ: пустой, не PDF или больше 15 МБ", small_f)
    b3 = box(x, 470, bw, bh, "Создать document со статусом processing")
    b4 = box(x, 600, bw, bh, "Разобрать каждую страницу библиотекой pypdf")
    b_bad = box(40, 590, 250, 110, "PDF не читается: статус error, страницы откатываются", small_f)
    d2 = dia(cx, 790, "На странице есть текст?")
    b_text = box(40, 900, 280, 90, "page_kind = text, markdown = текст", small_f)
    b_raster = box(780, 900, 280, 100, "page_kind = raster, пометка, что это скан", small_f)
    b5 = box(x, 1060, bw, bh, "Записать строки в document_page")
    b6 = box(x, 1190, bw, 90, "Подобрать роли: fn_role_ids_for_text по страницам text")
    b7 = box(x, 1330, bw, 90, "document_role со source = auto, статус done")
    b8 = box(x, 1470, bw, bh, "Просмотр текста и скачивание файла .md")

    def vlink(a, b):
        ax, ay, aw, ah = a
        bx, by, bw_, bh_ = b
        line(d, (ax + aw / 2, ay + ah), (bx + bw_ / 2, by), 3)

    vlink(b1, b2)
    line(d, (cx, 160 + bh), (cx, 340 - 65), 3)
    line(d, (cx - 260, 340), (40 + 250, 345), 3)
    label_near(d, (cx - 280, 318), "нет", small_f, "rm")
    line(d, (cx, 340 + 65), (cx, 470), 3)
    label_near(d, (cx + 16, 420), "да", small_f, "lm")
    vlink(b3, b4)
    line(d, (cx, 600 + bh), (cx, 790 - 65), 3)
    line(d, (cx - 260, 790), (40 + 280, 900), 3)
    label_near(d, (cx - 280, 760), "да", small_f, "rm")
    line(d, (cx + 260, 790), (780, 900), 3)
    label_near(d, (cx + 280, 760), "нет", small_f, "lm")
    line(d, (180, 990), (cx - 80, 1060), 3)
    line(d, (920, 1000), (cx + 80, 1060), 3)
    vlink(b5, b6)
    vlink(b6, b7)
    vlink(b7, b8)

    line(d, (290, 645), (x, 639), 3)

    save(im, "01_flow.png")


def _hits(box, pt, inset=0):
    x, y, w, h = box
    return x + inset <= pt[0] <= x + w - inset and y + inset <= pt[1] <= y + h - inset





def crop_save(im, name, margin=18):
    gray = im.convert("L")
    mask = gray.point(lambda p: 0 if p > 248 else 255)
    bbox = mask.getbbox()
    if not bbox:
        save(im, name)
        return
    x0 = max(0, bbox[0] - margin)
    y0 = max(0, bbox[1] - margin)
    x1 = min(im.width, bbox[2] + margin)
    y1 = min(im.height, bbox[3] + margin)
    save(im.crop((x0, y0, x1, y1)), name)


def draw_chen():
    w, h = 1500, 1860
    im = Image.new("RGB", (w, h), "white")
    d = ImageDraw.Draw(im)
    name_f = font(24, True)
    small_f = font(16)
    card_f = font(18, True)
    tiny = font(15)

    spec = {
        "dep": (200, 48, 260, 68, "Подразделение", "department"),
        "emp": (200, 250, 260, 68, "Сотрудник", "employee"),
        "proj": (700, 48, 250, 68, "Проект", "project"),
        "asg": (700, 250, 270, 68, "Назначение", "project_assignment"),
        "doc": (690, 470, 280, 78, "Документ", "document"),
        "kind": (1220, 390, 250, 64, "Вид документа", "document_kind"),
        "party": (1220, 520, 250, 64, "Контрагент", "counterparty"),
        "page": (1220, 650, 250, 64, "Страница", "document_page"),
        "note": (1220, 780, 250, 64, "Примечание", "document_note"),
        "tag": (1220, 910, 250, 64, "Метка", "tag"),
        "user": (40, 1280, 250, 68, "Учётная запись", "app_user"),
        "sess": (430, 1280, 250, 68, "Сессия", "user_session"),
        "role": (820, 1280, 230, 68, "Роль", "role"),
        "blog": (40, 1540, 250, 68, "Журнал копий", "backup_log"),
        "mig": (820, 1540, 300, 68, "Версия миграции", "schema_migration"),
    }
    boxes = {key: item[:4] for key, item in spec.items()}
    problems = []

    def center_y(key):
        x, y, bw, bh = boxes[key]
        return y + bh / 2

    def center_x(key):
        x, y, bw, bh = boxes[key]
        return x + bw / 2

    segments = []

    def seg(a, b):
        segments.append((a, b))
        line(d, a, b, 2)

    def diamond_at(cx, cy, label, dw=148, dh=58):
        rect_d = (cx - dw / 2, cy - dh / 2, dw, dh)
        for key, box in boxes.items():
            if _overlap(rect_d, box, 1):
                problems.append(f"ромб «{label}» наезжает на {key}")
        diamond(d, (cx, cy), dw, dh)
        lines = wrap(d, label, tiny, dw - 44)
        text_in_box(d, (cx - (dw - 48) / 2, cy - dh / 2 + 6, dw - 48, dh - 8), lines, tiny)
        return rect_d

    def mark(pt, text, dx, dy):
        label_near(d, (pt[0] + dx, pt[1] + dy), text, card_f, "mm")

    def lab(x, y, text):
        label_near(d, (x, y), text, card_f, "mm")

    # подчиняется — петля слева от подразделения
    diamond_at(120, center_y("dep"), "подчиняется", 120, 52)
    dep = boxes["dep"]
    seg((180, dep[1] + 16), (dep[0], dep[1] + 16))
    seg((180, dep[1] + dep[3] - 16), (dep[0], dep[1] + dep[3] - 16))
    seg((120, center_y("dep") - 26), (120, dep[1] + 16))
    seg((120, center_y("dep") + 26), (120, dep[1] + dep[3] - 16))
    lab(dep[0] - 40, dep[1] + 16 - 14, "1")
    lab(dep[0] - 40, dep[1] + dep[3] - 16 + 14, "N")

    # числится
    diamond_at(center_x("dep"), (boxes["dep"][1] + boxes["dep"][3] + boxes["emp"][1]) / 2, "числится", 140, 54)
    seg((center_x("dep"), boxes["dep"][1] + boxes["dep"][3]), (center_x("dep"), 168))
    seg((center_x("emp"), 222), (center_x("emp"), boxes["emp"][1]))
    mark((center_x("dep"), boxes["dep"][1] + boxes["dep"][3]), "1", 18, 10)
    mark((center_x("emp"), boxes["emp"][1]), "N", 18, -12)

    # ведёт
    diamond_at((boxes["dep"][0] + boxes["dep"][2] + boxes["proj"][0]) / 2, center_y("dep"), "ведёт", 130, 54)
    seg((boxes["dep"][0] + boxes["dep"][2], center_y("dep")), (520, center_y("dep")))
    seg((650, center_y("proj")), (boxes["proj"][0], center_y("proj")))
    mark((boxes["dep"][0] + boxes["dep"][2], center_y("dep")), "1", 10, -14)
    mark((boxes["proj"][0], center_y("proj")), "N", -10, -14)

    # участник
    diamond_at((boxes["emp"][0] + boxes["emp"][2] + boxes["asg"][0]) / 2, center_y("emp"), "участник", 140, 54)
    seg((boxes["emp"][0] + boxes["emp"][2], center_y("emp")), (510, center_y("emp")))
    seg((650, center_y("asg")), (boxes["asg"][0], center_y("asg")))
    mark((boxes["emp"][0] + boxes["emp"][2], center_y("emp")), "1", 10, -14)
    mark((boxes["asg"][0], center_y("asg")), "N", -10, -14)

    # по проекту
    diamond_at(center_x("proj"), (boxes["proj"][1] + boxes["proj"][3] + boxes["asg"][1]) / 2, "проект", 130, 54)
    seg((center_x("proj"), boxes["proj"][1] + boxes["proj"][3]), (center_x("proj"), 168))
    seg((center_x("asg"), 222), (center_x("asg"), boxes["asg"][1]))
    mark((center_x("proj"), boxes["proj"][1] + boxes["proj"][3]), "1", 20, 10)
    mark((center_x("asg"), boxes["asg"][1]), "N", 20, -12)

    # входит: обход справа от назначения, в верх документа
    diamond_at(1040, 200, "входит", 120, 52)
    seg((boxes["proj"][0] + boxes["proj"][2], center_y("proj")), (1040, center_y("proj")))
    seg((1040, center_y("proj")), (1040, 174))
    seg((1040, 226), (1040, 430))
    seg((1040, 430), (center_x("doc"), 430))
    seg((center_x("doc"), 430), (center_x("doc"), boxes["doc"][1]))
    lab(center_x("doc") + 16, boxes["doc"][1] - 12, "N")
    mark((boxes["proj"][0] + boxes["proj"][2], center_y("proj")), "1", 8, -16)

    # загрузил
    diamond_at(520, center_y("doc"), "загрузил", 140, 54)
    seg((center_x("emp"), boxes["emp"][1] + boxes["emp"][3]), (center_x("emp"), center_y("doc")))
    seg((center_x("emp"), center_y("doc")), (450, center_y("doc")))
    seg((590, center_y("doc")), (boxes["doc"][0], center_y("doc")))
    mark((boxes["doc"][0], center_y("doc")), "N", -10, -16)
    mark((center_x("emp"), boxes["emp"][1] + boxes["emp"][3]), "1", 18, 12)

    # шина справа от документа к пяти сущностям
    bus_x = 1040
    links = [
        ("kind", "вид", "1", "N"),
        ("party", "контрагент", "1", "N"),
        ("page", "страница", "1", "N"),
        ("note", "примечание", "1", "N"),
        ("tag", "помечен", "N", "N"),
    ]
    ys = []
    for key, label, ca, cb in links:
        cy = center_y(key)
        ys.append(cy)
        diamond_at((bus_x + boxes[key][0]) / 2, cy, label, 112, 48)
        seg((bus_x, cy), (boxes[key][0], cy))
        lab(bus_x + 22, cy - 16, ca)
        lab(boxes[key][0] - 12, cy - 16, cb)
    seg((bus_x, min(ys)), (bus_x, max(ys)))
    seg((boxes["doc"][0] + boxes["doc"][2], center_y("doc")), (bus_x, center_y("doc")))
    lab(boxes["doc"][0] + boxes["doc"][2] + 10, center_y("doc") - 16, "1")

    # автор: от сотрудника по левому полю вниз и в примечание снизу
    diamond_at(70, 1100, "автор", 100, 46)
    seg((boxes["emp"][0], center_y("emp")), (70, center_y("emp")))
    seg((70, center_y("emp")), (70, 1077))
    seg((70, 1123), (70, 1160))
    seg((70, 1160), (center_x("note"), 1160))
    seg((center_x("note"), 1160), (center_x("note"), boxes["note"][1] + boxes["note"][3]))
    mark((boxes["emp"][0], center_y("emp")), "1", -14, -14)
    mark((center_x("note"), boxes["note"][1] + boxes["note"][3]), "N", 16, 12)

    # служебная рамка
    d.rectangle((24, 1188, 1470, 1720), outline="black", width=3)
    d.rectangle((24, 1188, 430, 1232), outline="black", fill="white", width=2)
    d.text((36, 1196), "Служебные, не из десятки", font=name_f, fill="black")

    # сессия
    diamond_at((boxes["user"][0] + boxes["user"][2] + boxes["sess"][0]) / 2, center_y("user"), "сессия", 120, 50)
    seg((boxes["user"][0] + boxes["user"][2], center_y("user")), (320, center_y("user")))
    seg((400, center_y("user")), (boxes["sess"][0], center_y("user")))
    mark((boxes["user"][0] + boxes["user"][2], center_y("user")), "1", 8, -16)
    mark((boxes["sess"][0], center_y("user")), "N", -8, -16)

    # запустил
    diamond_at(center_x("user"), (boxes["user"][1] + boxes["user"][3] + boxes["blog"][1]) / 2, "запустил", 130, 50)
    seg((center_x("user"), boxes["user"][1] + boxes["user"][3]), (center_x("user"), 1420))
    seg((center_x("blog"), 1500), (center_x("blog"), boxes["blog"][1]))
    mark((center_x("user"), boxes["user"][1] + boxes["user"][3]), "1", 18, 12)
    mark((center_x("blog"), boxes["blog"][1]), "N", 18, -12)

    # имеет роль: под строкой сессии, не через прямоугольник sess
    rel_y = boxes["user"][1] + boxes["user"][3] + 90
    diamond_at(620, rel_y, "имеет роль", 150, 48)
    seg((boxes["user"][0] + boxes["user"][2], boxes["user"][1] + boxes["user"][3]), (boxes["user"][0] + boxes["user"][2], rel_y))
    seg((boxes["user"][0] + boxes["user"][2], rel_y), (545, rel_y))
    seg((695, rel_y), (center_x("role"), rel_y))
    seg((center_x("role"), rel_y), (center_x("role"), boxes["role"][1] + boxes["role"][3]))
    mark((boxes["user"][0] + boxes["user"][2], boxes["user"][1] + boxes["user"][3]), "N", 14, 16)
    mark((center_x("role"), boxes["role"][1] + boxes["role"][3]), "N", 16, 14)

    # доступ: от низа документа вверх к роли не ведём сквозь шину.
    # Линия по центру роли от низа документа до верха роли.
    diamond_at(center_x("role"), 1120, "доступ", 110, 46)
    seg((center_x("role"), boxes["role"][1]), (center_x("role"), 1143))
    seg((center_x("role"), 1097), (center_x("role"), boxes["doc"][1] + boxes["doc"][3]))
    mark((center_x("doc"), boxes["doc"][1] + boxes["doc"][3]), "N", 24, 16)
    mark((center_x("role"), boxes["role"][1]), "N", 18, -10)

    # карточка 1—1
    diamond_at(175, 430, "карточка", 110, 46)
    seg((boxes["emp"][0] + 36, boxes["emp"][1] + boxes["emp"][3]), (175, boxes["emp"][1] + boxes["emp"][3]))
    seg((175, boxes["emp"][1] + boxes["emp"][3]), (175, 407))
    seg((175, 453), (175, boxes["user"][1]))
    seg((175, boxes["user"][1]), (boxes["user"][0] + 80, boxes["user"][1]))
    mark((boxes["emp"][0] + 36, boxes["emp"][1] + boxes["emp"][3]), "1", 16, 14)
    mark((boxes["user"][0] + 80, boxes["user"][1]), "1", 12, -12)

    if problems:
        print("CHEN PROBLEMS:")
        for item in problems:
            print(" -", item)

    for key, item in spec.items():
        x, y, bw, bh, title, table = item
        rect(d, (x, y, bw, bh), 3)
        text_in_box(d, (x, y + 2, bw, bh - 24), [title], name_f)
        tw = d.textlength(table, font=small_f)
        d.text((x + (bw - tw) / 2, y + bh - 24), table, font=small_f, fill="black")

    d.text((40, 1760), "Связь «помечен» — таблица document_tag (assigned_at). Связь «доступ» — document_role (source).", font=small_f, fill="black")
    d.text((40, 1790), "Ромб «имеет роль» — это user_role. schema_migration без внешних ключей. parent_id у подразделения может быть пустым.", font=small_f, fill="black")
    crop_save(im, "02_chen.png")


def _overlap(a, b, pad=0):
    ax, ay, aw, ah = a
    bx, by, bw, bh = b
    return not (ax + aw + pad <= bx or bx + bw + pad <= ax or ay + ah + pad <= by or by + bh + pad <= ay)


def draw_idef():
    im = Image.new("RGB", (1740, 1540), "white")
    d = ImageDraw.Draw(im)
    title_f = font(20, True)
    col_f = font(18)
    boxes = {}

    def card(key, x, y, width, title, pk, rest):
        head = 34
        line_h = 26
        height = head + 8 + (len(pk) + len(rest)) * line_h + (8 if pk and rest else 0)
        rect(d, (x, y, width, height), 2)
        d.line((x, y + head, x + width, y + head), fill="black", width=2)
        d.text((x + 10, y + 6), title, font=title_f, fill="black")
        yy = y + head + 6
        for item in pk:
            d.text((x + 10, yy), item, font=col_f, fill="black")
            yy += line_h
        if pk and rest:
            d.line((x + 4, yy, x + width - 4, yy), fill="black", width=1)
            yy += 4
        for item in rest:
            d.text((x + 10, yy), item, font=col_f, fill="black")
            yy += line_h
        boxes[key] = (x, y, width, height)
        return height

    # три столбца: учётные записи, справочники, документы
    col_w = 470
    x1, x2, x3 = 20, 630, 1250
    w3 = 400
    gap = 28
    y = 24
    y += card("role", x1, y, col_w, "role", ["id   PK"], [
        "name   UQ", "description", "keywords", "is_admin", "can_upload", "can_edit",
        "can_delete", "can_report", "can_backup", "can_manage_users",
    ]) + gap
    y += card("user", x1, y, col_w, "app_user", ["id   PK"], ["login   UQ", "password_hash", "full_name", "is_locked"]) + gap
    y += card("sess", x1, y, col_w, "user_session", ["id   PK"], ["user_id   FK", "token   UQ", "created_at", "expires_at"]) + gap
    y += card("urole", x1, y, col_w, "user_role", ["id   PK"], ["user_id   FK", "role_id   FK", "UQ (user_id, role_id)"]) + gap
    y += card("blog", x1, y, col_w, "backup_log", ["id   PK"], ["started_at", "finished_at", "ok", "file_name", "message", "created_by   FK"]) + gap
    card("mig", x1, y, col_w, "schema_migration", ["version   PK"], ["applied_at"])

    y = 24
    y += card("dep", x2, y, col_w, "department", ["id   PK"], ["name   UQ", "parent_id   FK"]) + gap
    y += card("emp", x2, y, col_w, "employee", ["id   PK"], ["user_id   FK UQ", "department_id   FK", "position", "phone"]) + gap
    y += card("proj", x2, y, col_w, "project", ["id   PK"], ["name", "department_id   FK", "started_on"]) + gap
    y += card("asg", x2, y, col_w, "project_assignment", ["id   PK"], [
        "project_id   FK", "employee_id   FK", "duty", "UQ (project_id, employee_id)",
    ]) + gap
    y += card("party", x2, y, col_w, "counterparty", ["id   PK"], ["name", "inn   UQ"]) + gap
    card("kind", x2, y, col_w, "document_kind", ["id   PK"], ["name   UQ"])

    y = 24
    y += card("doc", x3, y, w3, "document", ["id   PK"], [
        "title", "file_name", "file_type", "status", "project_id   FK", "counterparty_id   FK",
        "kind_id   FK", "uploaded_by   FK", "uploaded_at", "updated_at",
    ]) + gap
    y += card("page", x3, y, w3, "document_page", ["id   PK"], [
        "document_id   FK", "page_no", "page_kind", "method", "markdown", "UQ (document_id, page_no)",
    ]) + gap
    y += card("tag", x3, y, w3, "tag", ["id   PK"], ["name   UQ"]) + gap
    y += card("dtag", x3, y, w3, "document_tag", ["id   PK"], [
        "document_id   FK", "tag_id   FK", "assigned_at", "UQ (document_id, tag_id)",
    ]) + gap
    y += card("note", x3, y, w3, "document_note", ["id   PK"], [
        "document_id   FK", "author_id   FK", "body", "created_at",
    ]) + gap
    card("drole", x3, y, w3, "document_role", ["id   PK"], [
        "document_id   FK", "role_id   FK", "source", "UQ (document_id, role_id)",
    ])

    verticals = []

    def vseg(x, y1, y2):
        verticals.append((x, min(y1, y2), max(y1, y2)))
        line(d, (x, y1), (x, y2), 2)

    def hseg(a, b):
        y = a[1]
        left, right = sorted((a[0], b[0]))
        hits = [vx for (vx, vy1, vy2) in verticals if left + 8 < vx < right - 8 and vy1 + 2 < y < vy2 - 2]
        cur = left
        for vx in sorted(hits):
            line(d, (cur, y), (vx - 7, y), 2)
            d.ellipse((vx - 7, y - 8, vx + 7, y + 6), fill="white")
            d.arc((vx - 7, y - 8, vx + 7, y + 6), 180, 360, fill="black", width=2)
            cur = vx + 7
        line(d, (cur, y), (right, y), 2)

    def arrow(x, y, direction):
        if direction == "right":
            pts = [(x, y), (x - 15, y - 9), (x - 15, y + 9)]
        elif direction == "left":
            pts = [(x, y), (x + 15, y - 9), (x + 15, y + 9)]
        elif direction == "down":
            pts = [(x, y), (x - 9, y - 15), (x + 9, y - 15)]
        else:
            pts = [(x, y), (x - 9, y + 15), (x + 9, y + 15)]
        d.polygon(pts, outline="black", fill="white")

    def cy(key):
        return boxes[key][1] + boxes[key][3] / 2

    def row_y(key, index):
        return boxes[key][1] + 40 + index * 26 + 9

    def link_down(parent, child):
        pb = boxes[parent]
        cb = boxes[child]
        x = pb[0] + pb[2] / 2
        line(d, (x, pb[1] + pb[3]), (x, cb[1] - 14), 2)
        arrow(x, cb[1], "down")

    # связи родитель -> ребёнок по свободным полям между столбцами
    def link(parent, child, lane, prow=0, crow=0):
        pb = boxes[parent]
        cb = boxes[child]
        py = row_y(parent, prow) if prow is not None else cy(parent)
        chy = row_y(child, crow) if crow is not None else cy(child)
        if pb[0] < lane < pb[0] + pb[2]:
            px, in_dir = pb[0], "left"
        else:
            px, in_dir = pb[0] + pb[2], "right"
        if cb[0] < lane < cb[0] + cb[2]:
            cx_, out_dir = cb[0] + cb[2], "left"
        elif lane > cb[0]:
            cx_, out_dir = cb[0] + cb[2], "left"
        else:
            cx_, out_dir = cb[0], "right"
        hseg((px, py), (lane, py))
        vseg(lane, py, chy)
        hseg((lane, chy), (cx_, chy))
        arrow(cx_, chy, out_dir)

    def self_loop(key, lane, top_row, bottom_row):
        b = boxes[key]
        top = row_y(key, top_row)
        bot = row_y(key, bottom_row)
        hseg((b[0], top), (lane, top))
        vseg(lane, top, bot)
        hseg((lane, bot), (b[0], bot))
        arrow(b[0], bot, "right")

    link_down("user", "sess")
    link_down("dep", "emp")
    link_down("proj", "asg")
    link_down("doc", "page")
    link_down("tag", "dtag")

    self_loop("dep", 600, 0, 2)

    link("user", "emp", 505, 0, 0)
    link("user", "urole", 521, 0, 0)
    link("role", "urole", 537, 0, 1)
    link("user", "blog", 553, 0, 5)
    link("role", "drole", 569, 0, 1)

    link("emp", "asg", 1115, 0, 1)
    link("dep", "proj", 1131, 0, 1)

    link("emp", "note", 1147, 0, 1)
    link("emp", "doc", 1163, 0, 7)
    link("proj", "doc", 1179, 0, 4)
    link("party", "doc", 1195, 0, 5)
    link("kind", "doc", 1211, 0, 6)

    link("doc", "dtag", 1662, 0, 0)
    link("doc", "note", 1677, 0, 0)
    link("doc", "drole", 1692, 0, 0)

    legend_y = max(box[1] + box[3] for box in boxes.values()) + 26
    d.text((30, legend_y), "PK — первичный ключ, FK — внешний ключ, UQ — уникальность.", font=col_f, fill="black")
    d.text((30, legend_y + 28), "Линия идёт от родителя к ребёнку, пустой треугольник на конце — сторона «многие».", font=col_f, fill="black")
    d.text((30, legend_y + 56), "Дугой на линии показан переход через другую связь.", font=col_f, fill="black")
    crop_save(im, "03_idef.png")


def draw_modules():
    w, h = 1500, 860
    im = Image.new("RGB", (w, h), "white")
    d = ImageDraw.Draw(im)
    title_f = font(24, True)
    small_f = font(18)

    def box(x, y, bw, bh, text):
        rect(d, (x, y, bw, bh), 3)
        lines = wrap(d, text, small_f, bw - 16)
        text_in_box(d, (x, y, bw, bh), lines, small_f)
        return (x, y, bw, bh)

    main = box(560, 24, 380, 70, "main.py  —  маршруты FastAPI")
    # шина над первым рядом и отдельная шина над вторым, вертикаль только в разрыве ряда
    spine_x = 750
    line(d, (spine_x, 94), (spine_x, 150), 2)
    line(d, (40, 150), (1460, 150), 2)

    row1 = [
        (30, 180, "auth.py", "сессия и флаги"),
        (320, 180, "models.py", "таблицы"),
        (980, 180, "reports.py", "пять отчётов"),
        (1240, 180, "backup.py", "pg_dump и SFTP"),
    ]
    for x, y, name, hint in row1:
        box(x, y, 250, 90, name + " — " + hint)
        line(d, (x + 125, 150), (x + 125, y), 2)

    line(d, (spine_x, 150), (spine_x, 390), 2)
    line(d, (40, 390), (1460, 390), 2)
    row2 = [
        (30, 420, "importer.py", "CSV контрагентов"),
        (320, 420, "pdf_text.py", "разбор PDF"),
        (610, 420, "migrate.py", "шаги up и down"),
        (900, 420, "generate_data.py", "добор до 1000"),
        (1220, 420, "passwords.py", "хеш bcrypt"),
    ]
    for x, y, name, hint in row2:
        box(x, y, 250, 90, name + " — " + hint)
        line(d, (x + 125, 390), (x + 125, y), 2)

    cfg = box(500, 640, 500, 70, "config.py — переменные окружения, без паролей в коде")
    line(d, (735, 510), (750, 640), 2)
    d.text((30, 760), "Линии идут по шинам и не пересекают блоки. Схему создают файлы migrations, не Tortoise.", font=small_f, fill="black")
    # разрыв первого ряда: spine_x=750, блоки кончаются на 570 и начинаются на 980
    crop_save(im, "04_modules.png")


def draw_sequence():
    w, h = 1500, 1500
    im = Image.new("RGB", (w, h), "white")
    d = ImageDraw.Draw(im)
    head_f = font(20, True)
    msg_f = font(18)
    small_f = font(16)

    names = ["Пользователь", "Страница", "main.py", "pdf_text.py", "PostgreSQL"]
    xs = [120, 400, 700, 1020, 1320]
    top = 24
    life_bottom = 1120
    for x, name in zip(xs, names):
        bw = 190
        rect(d, (x - bw / 2, top, bw, 52), 2)
        text_in_box(d, (x - bw / 2, top, bw, 52), [name], head_f)
        d.line((x, top + 52, x, life_bottom), fill="black", width=1)

    def arrow(x1, x2, y, text, dashed=False):
        if dashed:
            step = 10
            direction = 1 if x2 > x1 else -1
            pos = x1
            guard = 0
            while (x2 - pos) * direction > 1 and guard < 400:
                nxt = pos + direction * 8
                if (x2 - nxt) * direction < 0:
                    nxt = x2
                if guard % 2 == 0:
                    d.line((pos, y, nxt, y), fill="black", width=2)
                pos = nxt
                guard += 1
        else:
            d.line((x1, y, x2, y), fill="black", width=2)
        ang = 0 if x2 > x1 else math.pi
        size = 11
        tip = x2
        p2 = (tip - size * math.cos(ang - 0.45), y - size * math.sin(ang - 0.45))
        p3 = (tip - size * math.cos(ang + 0.45), y - size * math.sin(ang + 0.45))
        d.polygon([(tip, y), p2, p3], outline="black", fill="white")
        label_x = (x1 + x2) / 2
        tw = d.textlength(text, font=msg_f)
        d.rectangle((label_x - tw / 2 - 3, y - 26, label_x + tw / 2 + 3, y - 2), fill="white")
        d.text((label_x - tw / 2, y - 24), text, font=msg_f, fill="black")

    arrow(xs[0], xs[1], 130, "файл PDF и кнопка разбора", False)
    arrow(xs[1], xs[2], 220, "POST /api/documents", False)
    # проверка — прямоугольник справа от линии main, не вылезает на pdf_text
    d.rectangle((xs[2] + 12, 280, xs[3] - 16, 340), outline="black", width=2, fill="white")
    d.text((xs[2] + 22, 292), "проверка can_upload,", font=small_f, fill="black")
    d.text((xs[2] + 22, 314), "размера и расширения .pdf", font=small_f, fill="black")
    arrow(xs[2], xs[4], 400, "INSERT document, status = processing", False)
    arrow(xs[2], xs[3], 490, "extract_pages", False)
    arrow(xs[3], xs[2], 580, "text или raster, method = code", True)
    arrow(xs[2], xs[4], 680, "BEGIN, INSERT document_page", False)
    arrow(xs[2], xs[4], 770, "SELECT fn_role_ids_for_text", False)
    arrow(xs[2], xs[4], 860, "INSERT document_role, source = auto", False)
    arrow(xs[2], xs[4], 950, "UPDATE status = done, COMMIT", False)
    arrow(xs[2], xs[1], 1040, "карточка и markdown", True)
    arrow(xs[1], xs[0], 1100, "текст и ссылка «Скачать .md»", True)

    d.rectangle((40, 1180, 1460, 1450), outline="black", width=2, fill="white")
    d.text((56, 1200), "Если разбор PDF падает", font=head_f, fill="black")
    d.text((56, 1248), "Вставка страниц и ролей откатывается вместе с транзакцией.", font=msg_f, fill="black")
    d.text((56, 1284), "Строка document создана раньше, поэтому остаётся со статусом error.", font=msg_f, fill="black")
    d.text((56, 1340), "Пустой файл, не PDF и файл больше 15 МБ отсекаются до INSERT.", font=msg_f, fill="black")
    d.text((56, 1376), "В этом случае строки document нет.", font=msg_f, fill="black")
    crop_save(im, "05_sequence.png")


if __name__ == "__main__":
    draw_flow()
    draw_chen()
    draw_idef()
    draw_modules()
    draw_sequence()
