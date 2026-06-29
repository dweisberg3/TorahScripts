# Name That Parsha

A small web quiz that tests how well you know the Torah: a handful of words
appear from somewhere in the Five Books, and you guess which **parsha** they
come from.

## How it works

1. **Set the length** — choose how many words in a row to show.
2. **New verse** — the app picks a random parsha and shows a random run of that
   many consecutive words. The run is taken from the parsha's text as one
   stream, so it can span across a verse boundary (overlap two verses).
3. **Guess** — pick a parsha from the dropdown (grouped by book) and press
   **Enter**.
4. **Results** — you find out whether you were right, what the correct parsha
   is, and your running score. Press **Enter** again for the next one.

## Running it

The simplest way (no setup):

- Open `index.html` in a browser. The Hebrew text is fetched live from the
  [Sefaria API](https://www.sefaria.org). An internet connection is required.

Some browsers restrict pages opened from `file://`. If text won't load, serve
the folder over HTTP from this directory:

```bash
python3 -m http.server
# then open http://localhost:8000/
```

## Optional: offline mode

To avoid hitting the API at quiz time, prefetch all 54 parshiyot into a local
cache and serve the folder over HTTP:

```bash
pip install requests
python3 build_parsha_data.py   # writes parsha_data.json
python3 -m http.server         # open http://localhost:8000/
```

When `parsha_data.json` is present, the app loads it once at startup and runs
entirely from the cache.

## Files

- `index.html` — the page
- `style.css` — styling
- `parshiot.js` — the 54 parshiyot with their Sefaria verse ranges
- `app.js` — quiz logic (fetch, snippet selection, scoring)
- `build_parsha_data.py` — optional prefetch into `parsha_data.json`
