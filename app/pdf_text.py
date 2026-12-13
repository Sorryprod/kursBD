import io

from pypdf import PdfReader


def extract_pages(data: bytes) -> list[dict]:
    """Каждая страница PDF -> одна запись document_page.

    Текст есть -> page_kind=text. Текста нет (скан) -> page_kind=raster.
    Нейросеть в этой версии не вызывается, method всегда code.
    """
    try:
        reader = PdfReader(io.BytesIO(data))
    except Exception as exc:
        raise ValueError("файл не похож на PDF") from exc

    if reader.is_encrypted:
        raise ValueError("PDF закрыт паролем")

    pages: list[dict] = []
    for number, page in enumerate(reader.pages, start=1):
        text = (page.extract_text() or "").strip()
        if text:
            pages.append(
                {
                    "page_no": number,
                    "page_kind": "text",
                    "method": "code",
                    "markdown": text,
                }
            )
        else:
            pages.append(
                {
                    "page_no": number,
                    "page_kind": "raster",
                    "method": "code",
                    "markdown": "(на странице нет текста, это картинка или скан)",
                }
            )

    if not pages:
        raise ValueError("в PDF нет страниц")
    return pages
