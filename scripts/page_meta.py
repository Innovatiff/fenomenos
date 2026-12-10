#!/usr/bin/env python3
"""Títulos y descripciones de las páginas fijas, pensados para lo que la gente busca.

Fuente única: config/page-meta.json. Reescribe <title>, meta description,
og:title/og:description y twitter:title/description. Es idempotente.
"""
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def set_meta(text: str, attr: str, name: str, value: str) -> str:
    loose = re.compile(rf'<meta\s+[^>]*?{attr}="{re.escape(name)}"[^>]*>', re.S)
    found = loose.search(text)
    keep_id = re.search(r'\bid="([^"]+)"', found.group(0)) if found else None
    id_attr = f' id="{keep_id.group(1)}"' if keep_id else ""
    tag = f'<meta {attr}="{name}" content="{html.escape(value, quote=True)}"{id_attr} />'
    if found:
        return loose.sub(lambda _: tag, text, count=1)
    return text.replace("</title>", "</title>\n    " + tag, 1)


def main():
    pages = json.loads((ROOT / "config/page-meta.json").read_text())
    for path, meta in pages.items():
        page = ROOT / path
        text = page.read_text()
        title, desc = meta["title"], meta["description"]
        text = re.sub(r"<title>.*?</title>", f"<title>{html.escape(title, quote=False)}</title>", text, count=1, flags=re.S)
        text = set_meta(text, "name", "description", desc)
        for attr, key in (("property", "og:title"), ("name", "twitter:title")):
            if re.search(rf'{attr}="{key}"', text):
                text = set_meta(text, attr, key, meta.get("social", title))
        for attr, key in (("property", "og:description"), ("name", "twitter:description")):
            if re.search(rf'{attr}="{key}"', text):
                text = set_meta(text, attr, key, desc)
        page.write_text(text)
    print(json.dumps({"pages": len(pages)}))


if __name__ == "__main__":
    main()
