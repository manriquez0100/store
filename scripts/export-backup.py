"""Refresh the public, read-only fallback before publishing the shop. No Firebase reads."""
import json
import math
import re
import sqlite3
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
DATABASE = ROOT.parent / "Scrapper" / "data" / "catalog.sqlite3"
OUTPUT = ROOT / "public" / "catalog-backup.json"
COVER_HOSTS = {
    "pictures.abebooks.com", "m.media-amazon.com", "gandhi.vteximg.com.br",
    "http2.mlstatic.com", "porrua.mx", "tobeiradeoza.gal", "cdn.shopify.com",
    "libreriavalhalla.com", "static.wixstatic.com",
}


def clean(value):
    text = " ".join(str(value or "").split())
    if text.lower() in {"no disponible", "autor no disponible", "por confirmar"}:
        return ""
    return text[:350]


def public_entry(doc):
    if doc.get("availability") is False or str(doc.get("stock", 1)) in {"0", "0.0"}:
        return None
    # Explicit allowlist. Never export queries, costs, contact data or the source document.
    entry = {field: clean(doc.get(field)) for field in (
        "title", "author", "isbn", "format", "category", "condition", "edition", "language", "source"
    )}
    entry["title"] = entry["title"] or clean(doc.get("titulo"))
    entry["author"] = entry["author"] or clean(doc.get("autor"))
    entry["publisher"] = clean(doc.get("editorial") or doc.get("publisher"))
    if not entry["title"]:
        return None
    if re.search(r"\b(primera edici[oó]n|first edition)\b", entry["edition"], re.I):
        entry["firstEdition"] = True
    price = doc.get("price") or doc.get("precio")
    if isinstance(price, (float, int)) and math.isfinite(price) and price > 0:
        entry["price"] = price
    url = urlsplit(str(doc.get("imageUrl") or doc.get("portada") or ""))
    if url.scheme == "https" and (url.netloc in COVER_HOSTS or
            re.fullmatch(r"images?\.cdn\d+\.buscalibre\.com", url.netloc)):
        entry["imageUrl"] = f"https://{url.netloc}{url.path}"
    return {key: value for key, value in entry.items() if value}


def main():
    entries = {}
    with sqlite3.connect(DATABASE.as_uri() + "?mode=ro", uri=True) as db:
        db.execute("BEGIN")
        if db.execute("SELECT value FROM state WHERE key='ready'").fetchone() != ("1",):
            raise SystemExit("Catálogo incompleto. Se conserva la copia anterior.")
        for book_id, raw in db.execute("SELECT id, document FROM books ORDER BY id"):
            entry = public_entry(json.loads(raw))
            if entry and re.fullmatch(r"[A-Za-z0-9_-]+", book_id):
                entries[book_id] = entry
    if not entries:
        raise SystemExit("Catálogo vacío. Se conserva la copia anterior.")
    snapshot = dict(schema=1, project="store-ea555", collection="books", entries=entries)
    temporary = OUTPUT.with_suffix(".tmp")
    temporary.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    temporary.replace(OUTPUT)
    print(f"{len(entries)} fichas de referencia, {OUTPUT.stat().st_size} bytes.")


if __name__ == "__main__":
    main()
