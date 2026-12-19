"""Вызов нейросети для страниц, которые кодом не разобрать.

Поддержка двух вариантов (задаётся в .env):
- Ollama: локальная модель, токен не нужен.
- HuggingFace: облачный роутер, нужен HF_TOKEN.

Если ИИ не настроен или вернул ошибку, возвращаем понятную заглушку,
чтобы загрузка документа не падала целиком.
"""

import base64
import os

import httpx

PROMPT = (
    "Ты разбираешь страницу технического документа или чертежа. "
    "Опиши на русском, что на странице: детали, размеры, надписи, таблицы, "
    "условные обозначения. Ответ дай в Markdown. Если это не чертёж, "
    "просто аккуратно перепиши содержимое страницы."
)


def _provider() -> str:
    value = os.environ.get("AI_PROVIDER", "auto").strip().lower()
    if value in {"ollama", "hf"}:
        return value
    if os.environ.get("HF_TOKEN", "").strip():
        return "hf"
    if os.environ.get("OLLAMA_URL", "").strip() or os.environ.get("OLLAMA_MODEL", "").strip():
        return "ollama"
    return ""


def _ask_ollama(image_png: bytes) -> str:
    url = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434").strip().rstrip("/")
    model = os.environ.get("OLLAMA_MODEL", "gemma3").strip()
    payload = {
        "model": model,
        "stream": False,
        "messages": [
            {
                "role": "user",
                "content": PROMPT,
                "images": [base64.b64encode(image_png).decode("ascii")],
            }
        ],
    }
    with httpx.Client(timeout=180.0) as client:
        response = client.post(f"{url}/api/chat", json=payload)
        response.raise_for_status()
        data = response.json()
    return (data.get("message") or {}).get("content", "").strip()


def _ask_hf(image_png: bytes) -> str:
    token = os.environ.get("HF_TOKEN", "").strip()
    if not token:
        raise RuntimeError("Не задан HF_TOKEN")
    model = os.environ.get("HF_MODEL", "google/gemma-3-27b-it").strip()
    image_url = "data:image/png;base64," + base64.b64encode(image_png).decode("ascii")
    payload = {
        "model": model,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": PROMPT},
                    {"type": "image_url", "image_url": {"url": image_url}},
                ],
            }
        ],
        "max_tokens": 1200,
    }
    headers = {"Authorization": f"Bearer {token}"}
    with httpx.Client(timeout=180.0) as client:
        response = client.post(
            "https://router.huggingface.co/v1/chat/completions",
            json=payload,
            headers=headers,
        )
        response.raise_for_status()
        data = response.json()
    choices = data.get("choices") or []
    if not choices:
        return ""
    message = choices[0].get("message") or {}
    content = message.get("content", "")
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, dict) and item.get("type") == "text":
                parts.append(item.get("text", ""))
        content = "\n".join(parts)
    return str(content).strip()


def describe_image(image_png: bytes) -> tuple[str, str]:
    """Вернуть (markdown, method). method = neural или code (заглушка)."""
    provider = _provider()
    if not provider:
        return (
            "(Страница выглядит как скан/чертёж, но ИИ не настроен. "
            "Укажите AI_PROVIDER=ollama или HF_TOKEN в .env.)",
            "code",
        )
    try:
        if provider == "hf":
            text = _ask_hf(image_png)
        else:
            text = _ask_ollama(image_png)
    except Exception as exc:
        return f"(Не удалось разобрать страницу через ИИ: {exc})", "code"

    text = (text or "").strip()
    if not text:
        return "(ИИ вернул пустой ответ для этой страницы.)", "code"
    return text, "neural"
