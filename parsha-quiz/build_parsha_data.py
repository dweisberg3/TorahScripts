"""Prefetch every parsha's Hebrew text into parsha_data.json for offline use.

The web app (index.html) works without this by fetching from Sefaria live in
the browser. Running this script once produces a local cache so the app needs
no network at quiz time. Serve the folder over HTTP (see README) so the browser
can load the JSON:  python3 -m http.server

Usage:
    python3 build_parsha_data.py
"""

import json
import re
import sys
import time

import requests

SEFARIA_BASE = "https://www.sefaria.org"

# (english_name, sefaria_ref) for the 54 parshiyot. Mirrors parshiot.js.
PARSHIOT = [
    ("Bereshit", "Genesis 1:1-6:8"),
    ("Noach", "Genesis 6:9-11:32"),
    ("Lech-Lecha", "Genesis 12:1-17:27"),
    ("Vayera", "Genesis 18:1-22:24"),
    ("Chayei Sara", "Genesis 23:1-25:18"),
    ("Toldot", "Genesis 25:19-28:9"),
    ("Vayetzei", "Genesis 28:10-32:3"),
    ("Vayishlach", "Genesis 32:4-36:43"),
    ("Vayeshev", "Genesis 37:1-40:23"),
    ("Miketz", "Genesis 41:1-44:17"),
    ("Vayigash", "Genesis 44:18-47:27"),
    ("Vayechi", "Genesis 47:28-50:26"),
    ("Shemot", "Exodus 1:1-6:1"),
    ("Vaera", "Exodus 6:2-9:35"),
    ("Bo", "Exodus 10:1-13:16"),
    ("Beshalach", "Exodus 13:17-17:16"),
    ("Yitro", "Exodus 18:1-20:23"),
    ("Mishpatim", "Exodus 21:1-24:18"),
    ("Terumah", "Exodus 25:1-27:19"),
    ("Tetzaveh", "Exodus 27:20-30:10"),
    ("Ki Tisa", "Exodus 30:11-34:35"),
    ("Vayakhel", "Exodus 35:1-38:20"),
    ("Pekudei", "Exodus 38:21-40:38"),
    ("Vayikra", "Leviticus 1:1-5:26"),
    ("Tzav", "Leviticus 6:1-8:36"),
    ("Shmini", "Leviticus 9:1-11:47"),
    ("Tazria", "Leviticus 12:1-13:59"),
    ("Metzora", "Leviticus 14:1-15:33"),
    ("Achrei Mot", "Leviticus 16:1-18:30"),
    ("Kedoshim", "Leviticus 19:1-20:27"),
    ("Emor", "Leviticus 21:1-24:23"),
    ("Behar", "Leviticus 25:1-26:2"),
    ("Bechukotai", "Leviticus 26:3-27:34"),
    ("Bamidbar", "Numbers 1:1-4:20"),
    ("Nasso", "Numbers 4:21-7:89"),
    ("Beha'alotcha", "Numbers 8:1-12:16"),
    ("Sh'lach", "Numbers 13:1-15:41"),
    ("Korach", "Numbers 16:1-18:32"),
    ("Chukat", "Numbers 19:1-22:1"),
    ("Balak", "Numbers 22:2-25:9"),
    ("Pinchas", "Numbers 25:10-30:1"),
    ("Matot", "Numbers 30:2-32:42"),
    ("Masei", "Numbers 33:1-36:13"),
    ("Devarim", "Deuteronomy 1:1-3:22"),
    ("Vaetchanan", "Deuteronomy 3:23-7:11"),
    ("Eikev", "Deuteronomy 7:12-11:25"),
    ("Re'eh", "Deuteronomy 11:26-16:17"),
    ("Shoftim", "Deuteronomy 16:18-21:9"),
    ("Ki Teitzei", "Deuteronomy 21:10-25:19"),
    ("Ki Tavo", "Deuteronomy 26:1-29:8"),
    ("Nitzavim", "Deuteronomy 29:9-30:20"),
    ("Vayeilech", "Deuteronomy 31:1-31:30"),
    ("Ha'azinu", "Deuteronomy 32:1-32:52"),
    ("V'Zot HaBerachah", "Deuteronomy 33:1-34:12"),
]

HTML_TAG = re.compile(r"<[^>]*>")
CANTILLATION = re.compile(r"[֑-֯]")  # te'amim; nikud is kept


def flatten(node, out):
    if isinstance(node, list):
        for child in node:
            flatten(child, out)
    elif isinstance(node, str) and node:
        out.append(node)
    return out


def to_words(text):
    verses = [CANTILLATION.sub("", HTML_TAG.sub("", v)) for v in flatten(text, [])]
    return [w for w in " ".join(verses).split() if w]


def fetch_words(ref):
    url = f"{SEFARIA_BASE}/api/v3/texts/{ref}"
    params = {"version": "hebrew", "return_format": "text_only"}
    resp = requests.get(url, params=params, timeout=30)
    resp.raise_for_status()
    data = resp.json()
    versions = data.get("versions") or []
    if versions and versions[0].get("text"):
        return to_words(versions[0]["text"])
    # Fallback to v1
    resp = requests.get(f"{SEFARIA_BASE}/api/texts/{ref}", params={"context": 0}, timeout=30)
    resp.raise_for_status()
    return to_words(resp.json().get("he"))


def main():
    out = {}
    for name, ref in PARSHIOT:
        print(f"Fetching {name} ({ref}) ...", flush=True)
        try:
            words = fetch_words(ref)
        except Exception as exc:  # noqa: BLE001
            print(f"  !! failed: {exc}", file=sys.stderr)
            continue
        if not words:
            print(f"  !! no text for {name}", file=sys.stderr)
            continue
        out[name] = words
        time.sleep(0.3)  # be polite to the API

    with open("parsha_data.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    print(f"Wrote parsha_data.json with {len(out)} parshiyot.")


if __name__ == "__main__":
    main()
