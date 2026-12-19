import io
import os
from pathlib import Path

import pymupdf

from app.ai import describe_image


def _page_png(page: pymupdf.Page) -> bytes:
    pix = page.get_pixmap(dpi=150)
    return pix.tobytes("png")


def _vector_markdown(page: pymupdf.Page) -> str:
    drawings = page.get_drawings()
    lines = []
    rects = 0
    curves = 0
    for item in drawings:
        for part in item.get("items", []):
            kind = part[0]
            if kind == "l":
                lines.append(part)
            elif kind == "re":
                rects += 1
            elif kind in {"c", "qu"}:
                curves += 1
    text = (page.get_text("text") or "").strip()
    parts = ["# Векторная страница", ""]
    parts.append(f"Найдено графических объектов: {len(drawings)}")
    parts.append(f"Линий: {len(lines)}, прямоугольников: {rects}, кривых: {curves}")
    if lines:
        parts.append("")
        parts.append("Примеры линий (координаты):")
        for part in lines[:20]:
            p1, p2 = part[1], part[2]
            parts.append(f"- ({p1.x:.1f}, {p1.y:.1f}) -> ({p2.x:.1f}, {p2.y:.1f})")
        if len(lines) > 20:
            parts.append(f"- ... и ещё {len(lines) - 20} линий")
    if text:
        parts.append("")
        parts.append("Текст на странице:")
        parts.append(text)
    return "\n".join(parts).strip()


def extract_pdf_pages(data: bytes) -> list[dict]:
    """Разобрать PDF по страницам.

    Текстовая страница -> code/text.
    Векторная страница (есть drawings, текста мало) -> code/vector.
    Пустая/растровая страница -> нейросеть (или заглушка).
    """
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise ValueError("Файл не похож на PDF") from exc

    if doc.is_encrypted:
        doc.close()
        raise ValueError("PDF защищён паролем")
    if doc.page_count == 0:
        doc.close()
        raise ValueError("В PDF нет страниц")

    pages: list[dict] = []
    try:
        for number, page in enumerate(doc, start=1):
            text = (page.get_text("text") or "").strip()
            drawings = page.get_drawings()
            images = page.get_images()
            if len(text) >= 20:
                pages.append(
                    {
                        "page_no": number,
                        "page_kind": "text",
                        "method": "code",
                        "markdown": text,
                    }
                )
            elif drawings and len(text) < 20:
                pages.append(
                    {
                        "page_no": number,
                        "page_kind": "vector",
                        "method": "code",
                        "markdown": _vector_markdown(page),
                    }
                )
            else:
                png = _page_png(page)
                markdown, method = describe_image(png)
                kind = "raster" if images or not drawings else "vector"
                if not text and not drawings and not images:
                    kind = "raster"
                pages.append(
                    {
                        "page_no": number,
                        "page_kind": kind,
                        "method": method,
                        "markdown": markdown,
                    }
                )
    finally:
        doc.close()

    return pages


def _dxf_markdown(doc) -> str:
    msp = doc.modelspace()
    lines = []
    circles = []
    arcs = []
    texts = []
    dims = []
    other = 0
    for entity in msp:
        kind = entity.dxftype()
        if kind == "LINE":
            start = entity.dxf.start
            end = entity.dxf.end
            lines.append(f"- LINE ({start.x:.1f}, {start.y:.1f}) -> ({end.x:.1f}, {end.y:.1f})")
        elif kind == "CIRCLE":
            c = entity.dxf.center
            circles.append(f"- CIRCLE центр ({c.x:.1f}, {c.y:.1f}), радиус {entity.dxf.radius:.1f}")
        elif kind == "ARC":
            c = entity.dxf.center
            arcs.append(
                f"- ARC центр ({c.x:.1f}, {c.y:.1f}), радиус {entity.dxf.radius:.1f}, "
                f"углы {entity.dxf.start_angle:.1f}..{entity.dxf.end_angle:.1f}"
            )
        elif kind == "TEXT":
            texts.append(f"- TEXT: {entity.dxf.text}")
        elif kind == "MTEXT":
            texts.append(f"- MTEXT: {entity.plain_text()}")
        elif kind == "DIMENSION":
            try:
                dims.append(f"- DIMENSION: {entity.get_measurement():.2f}")
            except Exception:
                dims.append("- DIMENSION: (не удалось прочитать размер)")
        elif kind == "INSERT":
            name = entity.dxf.name if entity.dxf.hasattr("name") else "?"
            other += 1
            texts.append(f"- INSERT блок: {name}")
        else:
            other += 1

    parts = ["# DXF/DWG чертёж (разбор кодом)", ""]
    parts.append(f"Объектов в модели: {len(list(msp))}")
    if lines:
        parts.extend(["", "Линии:"])
        parts.extend(lines[:40])
        if len(lines) > 40:
            parts.append(f"- ... и ещё {len(lines) - 40}")
    if circles:
        parts.extend(["", "Окружности:"])
        parts.extend(circles[:30])
    if arcs:
        parts.extend(["", "Дуги:"])
        parts.extend(arcs[:30])
    if texts:
        parts.extend(["", "Текст и надписи:"])
        parts.extend(texts[:60])
    if dims:
        parts.extend(["", "Размеры:"])
        parts.extend(dims[:60])
    if other:
        parts.extend(["", f"Прочих объектов: {other}"])
    if len(parts) == 2:
        parts.append("В файле не найдено объектов модели.")
    return "\n".join(parts).strip()


def extract_dxf_pages(data: bytes) -> list[dict]:
    import ezdxf

    try:
        text = data.decode("utf-8", errors="replace")
        doc = ezdxf.read(io.StringIO(text))
    except Exception:
        # try as binary dxf/dwg stream via temp file
        import tempfile

        suffix = ".dxf"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(data)
            tmp_name = tmp.name
        try:
            doc = ezdxf.readfile(tmp_name)
        finally:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass

    markdown = _dxf_markdown(doc)
    return [
        {
            "page_no": 1,
            "page_kind": "vector",
            "method": "code",
            "markdown": markdown,
        }
    ]


def extract_dwg_pages(data: bytes) -> list[dict]:
    import tempfile

    import ezdxf
    from ezdxf.addons import odafc

    with tempfile.NamedTemporaryFile(delete=False, suffix=".dwg") as tmp:
        tmp.write(data)
        dwg_name = tmp.name
    dxf_name = dwg_name[:-4] + ".dxf"
    try:
        if odafc.is_installed():
            odafc.convert(dwg_name, dxf_name, replace=True)
            doc = ezdxf.readfile(dxf_name)
            markdown = _dxf_markdown(doc)
            return [
                {
                    "page_no": 1,
                    "page_kind": "vector",
                    "method": "code",
                    "markdown": markdown,
                }
            ]
        # fallback: try to read as binary DXF (some .dwg are actually dxf)
        try:
            doc = ezdxf.readfile(dwg_name)
            markdown = _dxf_markdown(doc)
            return [
                {
                    "page_no": 1,
                    "page_kind": "vector",
                    "method": "code",
                    "markdown": markdown,
                }
            ]
        except Exception as exc:
            raise ValueError(
                "DWG-файл не удалось прочитать: на машине не установлен ODA File Converter. "
                "Установите ODA File Converter или сохраните чертёж как DXF."
            ) from exc
    finally:
        for name in (dwg_name, dxf_name):
            try:
                os.unlink(name)
            except OSError:
                pass


def extract_pages(data: bytes, file_name: str) -> list[dict]:
    ext = Path(file_name).suffix.lower()
    if ext == ".pdf":
        return extract_pdf_pages(data)
    if ext == ".dxf":
        return extract_dxf_pages(data)
    if ext == ".dwg":
        return extract_dwg_pages(data)
    raise ValueError("Поддерживаются только PDF, DWG и DXF")
