#!/usr/bin/env python3
"""Mark short Blogger-archive posts noindex, following config/indexing-policy.json.

The posts stay online and linked; Google is only asked not to index those
whose own text (inside <article class="post">) is below archiveMinWords.
Re-running is idempotent and also removes the mark from posts that grew.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
POLICY = json.loads((ROOT / "config/indexing-policy.json").read_text())
META = '    <meta name="robots" content="noindex, follow" />\n'


def body_words(text: str) -> int:
    match = re.search(r'<article class="post">.*?</article>', text, re.S)
    body = re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " ", match.group(0) if match else "", flags=re.S)
    return len(body.split())


def main():
    minimum = POLICY.get("archiveMinWords", 0)
    marked = 0
    for item in json.loads((ROOT / "archivo/catalog.json").read_text()):
        page = ROOT / item["path"].lstrip("/")
        text = page.read_text()
        clean = text.replace(META, "")
        if body_words(clean) < minimum:
            clean = clean.replace('    <meta charset="UTF-8" />\n', '    <meta charset="UTF-8" />\n' + META, 1)
            marked += 1
        if clean != text:
            page.write_text(clean)
    print(json.dumps({"archive_noindex": marked, "minWords": minimum}))


if __name__ == "__main__":
    main()
