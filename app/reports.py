import csv
import io
from datetime import date, datetime
from pathlib import Path

from fastapi import HTTPException
from fpdf import FPDF
from tortoise import Tortoise

REPORTS = {
    "registry": "Реестр документов за период",
    "by_kind": "Документы по видам",
    "employees": "Сотрудники и число документов",
    "counterparties": "Контрагенты с числом документов не ниже порога",
    "pages": "Страницы документов за период",
}


def font_path() -> str:
    candidates = [
        r"C:\Windows\Fonts\arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return path
    raise HTTPException(status_code=500, detail="Нет шрифта с кириллицей для PDF")


def parse_period(date_from: str, date_to: str) -> tuple[date, date]:
    try:
        start = date.fromisoformat(date_from)
        end = date.fromisoformat(date_to)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Даты в формате ГГГГ-ММ-ДД") from exc
    if start > end:
        raise HTTPException(status_code=400, detail="Начало периода позже конца")
    return start, end


async def query_report(
    code: str,
    start: date,
    end: date,
    department_id: int | None,
    kind_id: int | None,
    min_count: int,
) -> tuple[list[str], list[list]]:
    conn = Tortoise.get_connection("default")
    if code == "registry":
        sql = """
            SELECT d.title, d.status, d.uploaded_at::date AS uploaded_on,
                   coalesce(k.name, '') AS kind_name,
                   p.name AS project_name,
                   dep.name AS department_name,
                   coalesce(c.name, '') AS counterparty_name
            FROM document d
            JOIN project p ON p.id = d.project_id
            JOIN department dep ON dep.id = p.department_id
            LEFT JOIN document_kind k ON k.id = d.kind_id
            LEFT JOIN counterparty c ON c.id = d.counterparty_id
            WHERE d.uploaded_at::date BETWEEN $1 AND $2
              AND ($3::int IS NULL OR dep.id = $3)
            ORDER BY d.uploaded_at DESC
            LIMIT 2000
        """
        rows = await conn.execute_query_dict(sql, [start, end, department_id])
        header = ["Документ", "Статус", "Дата", "Вид", "Проект", "Подразделение", "Контрагент"]
        body = [
            [r["title"], r["status"], str(r["uploaded_on"]), r["kind_name"], r["project_name"], r["department_name"], r["counterparty_name"]]
            for r in rows
        ]
        return header, body
    if code == "by_kind":
        sql = """
            SELECT k.name AS kind_name, count(*) AS docs
            FROM document d
            JOIN document_kind k ON k.id = d.kind_id
            WHERE d.uploaded_at::date BETWEEN $1 AND $2
            GROUP BY k.name
            HAVING count(*) >= $3
            ORDER BY docs DESC
        """
        rows = await conn.execute_query_dict(sql, [start, end, min_count])
        return ["Вид", "Документов"], [[r["kind_name"], r["docs"]] for r in rows]
    if code == "employees":
        sql = """
            SELECT u.full_name, e.position, dep.name AS department_name, count(d.id) AS docs
            FROM employee e
            JOIN app_user u ON u.id = e.user_id
            JOIN department dep ON dep.id = e.department_id
            LEFT JOIN document d ON d.uploaded_by = e.id
              AND d.uploaded_at::date BETWEEN $1 AND $2
            WHERE ($3::int IS NULL OR dep.id = $3)
            GROUP BY u.full_name, e.position, dep.name
            ORDER BY docs DESC
        """
        rows = await conn.execute_query_dict(sql, [start, end, department_id])
        return ["Сотрудник", "Должность", "Подразделение", "Документов"], [
            [r["full_name"], r["position"], r["department_name"], r["docs"]] for r in rows
        ]
    if code == "counterparties":
        sql = """
            SELECT c.name, c.inn, count(d.id) AS docs
            FROM counterparty c
            JOIN document d ON d.counterparty_id = c.id
            WHERE d.uploaded_at::date BETWEEN $1 AND $2
            GROUP BY c.name, c.inn
            HAVING count(d.id) >= $3
            ORDER BY docs DESC
        """
        rows = await conn.execute_query_dict(sql, [start, end, min_count])
        return ["Контрагент", "ИНН", "Документов"], [[r["name"], r["inn"], r["docs"]] for r in rows]
    if code == "pages":
        sql = """
            SELECT d.title, p.page_no, p.page_kind, p.method
            FROM document_page p
            JOIN document d ON d.id = p.document_id
            JOIN document_kind k ON k.id = d.kind_id
            WHERE d.uploaded_at::date BETWEEN $1 AND $2
              AND ($3::int IS NULL OR k.id = $3)
            ORDER BY d.id, p.page_no
            LIMIT 2000
        """
        rows = await conn.execute_query_dict(sql, [start, end, kind_id])
        return ["Документ", "Страница", "Тип", "Способ"], [
            [r["title"], r["page_no"], r["page_kind"], r["method"]] for r in rows
        ]
    raise HTTPException(status_code=404, detail="Нет такого отчёта")


async def department_count(department_id: int, start: date, end: date) -> int:
    conn = Tortoise.get_connection("default")
    rows = await conn.execute_query_dict(
        "SELECT fn_department_document_count($1, $2, $3) AS docs",
        [department_id, start, end],
    )
    return int(rows[0]["docs"])


def meta_lines(title: str, params: str, user_name: str) -> list[str]:
    return [
        title,
        f"Параметры: {params}",
        f"Сформирован: {datetime.now().strftime('%Y-%m-%d %H:%M')}",
        f"Пользователь: {user_name}",
    ]


def to_csv(title: str, params: str, user_name: str, header: list[str], rows: list[list]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    for line in meta_lines(title, params, user_name):
        writer.writerow([line])
    writer.writerow([])
    writer.writerow(header)
    writer.writerows(rows)
    return buf.getvalue().encode("utf-8-sig")


def to_pdf(title: str, params: str, user_name: str, header: list[str], rows: list[list]) -> bytes:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    pdf.add_font("Doc", "", font_path())
    pdf.set_font("Doc", size=12)
    width = pdf.epw
    for line in meta_lines(title, params, user_name):
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(width, 8, line)
    pdf.ln(2)
    pdf.set_font("Doc", size=10)
    shown = rows[:40]
    for row in [header, *shown]:
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(width, 6, " | ".join(str(cell) for cell in row))
    if len(rows) > 40:
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(width, 6, f"В PDF первые 40 строк из {len(rows)}. Полный набор в CSV.")
    return bytes(pdf.output())
