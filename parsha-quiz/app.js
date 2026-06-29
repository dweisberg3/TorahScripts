"use strict";

// ---- Data source -----------------------------------------------------------
// The app fetches Hebrew text from the Sefaria API directly in the browser.
// If a prebuilt ./parsha_data.json is present (see build_parsha_data.py) it is
// loaded once at startup and used as a cache so no network calls are needed.

const SEFARIA_BASE = "https://www.sefaria.org";

// parshaEnName -> array of word strings
const wordCache = {};

// ---- Text helpers ----------------------------------------------------------

function stripHtml(s) {
  return String(s).replace(/<[^>]*>/g, "");
}

// Sefaria ranged text comes back as arbitrarily nested arrays of verse strings.
// Flatten to a flat list of verse strings.
function flattenText(node, out) {
  out = out || [];
  if (Array.isArray(node)) {
    for (const child of node) flattenText(child, out);
  } else if (typeof node === "string" && node.length) {
    out.push(node);
  }
  return out;
}

// Turn a parsha's text into a flat list of words (verses concatenated, so a
// random window can naturally span a verse boundary).
function textToWords(text) {
  const verses = flattenText(text).map(stripHtml);
  return verses
    .join(" ")
    .replace(/[֑-֯]/g, "") // drop cantillation marks; keep nikud
    .split(/\s+/)
    .filter(Boolean);
}

// ---- Fetching --------------------------------------------------------------

async function fetchParshaWords(parsha) {
  if (wordCache[parsha.en]) return wordCache[parsha.en];

  // Primary: Sefaria v3 API, plain-text Hebrew.
  const v3 = `${SEFARIA_BASE}/api/v3/texts/${encodeURIComponent(parsha.ref)}` +
    `?version=hebrew&return_format=text_only`;
  let text = null;
  try {
    const r = await fetch(v3);
    if (r.ok) {
      const d = await r.json();
      if (d && d.versions && d.versions[0] && d.versions[0].text) {
        text = d.versions[0].text;
      }
    }
  } catch (e) { /* fall through to v1 */ }

  // Fallback: Sefaria v1 API, `he` field.
  if (!text) {
    const v1 = `${SEFARIA_BASE}/api/texts/${encodeURIComponent(parsha.ref)}?context=0`;
    const r = await fetch(v1);
    if (!r.ok) throw new Error(`Sefaria request failed (${r.status})`);
    const d = await r.json();
    text = d.he;
  }

  const words = textToWords(text);
  if (!words.length) throw new Error("No text returned for this parsha.");
  wordCache[parsha.en] = words;
  return words;
}

// Best-effort load of a prebuilt offline dataset. Harmless 404 over file://.
async function preloadLocalData() {
  try {
    const r = await fetch("./parsha_data.json");
    if (!r.ok) return;
    const data = await r.json();
    for (const key of Object.keys(data)) {
      if (Array.isArray(data[key]) && data[key].length) wordCache[key] = data[key];
    }
  } catch (e) { /* no local data; live fetch will be used */ }
}

// ---- Quiz state ------------------------------------------------------------

const state = {
  phase: "idle",     // "idle" | "loading" | "question" | "answered"
  current: null,     // the source parsha for the current question
  snippet: "",
  score: { correct: 0, total: 0 },
};

// ---- DOM -------------------------------------------------------------------

const el = {
  wordCount: document.getElementById("wordCount"),
  guess: document.getElementById("guess"),
  newBtn: document.getElementById("newBtn"),
  submitBtn: document.getElementById("submitBtn"),
  nextBtn: document.getElementById("nextBtn"),
  snippet: document.getElementById("snippet"),
  status: document.getElementById("status"),
  result: document.getElementById("result"),
  score: document.getElementById("score"),
};

function populateGuessOptions() {
  const byBook = {};
  for (const p of window.PARSHIOT) (byBook[p.book] = byBook[p.book] || []).push(p);

  const placeholder = '<option value="" disabled selected>— choose a parsha —</option>';
  let html = placeholder;
  for (const book of ["Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy"]) {
    html += `<optgroup label="${book}">`;
    for (const p of byBook[book]) {
      html += `<option value="${p.en}">${p.en} · ${p.he}</option>`;
    }
    html += "</optgroup>";
  }
  el.guess.innerHTML = html;
}

function setScore() {
  const { correct, total } = state.score;
  el.score.textContent = total
    ? `Score: ${correct} / ${total} (${Math.round((correct / total) * 100)}%)`
    : "Score: 0 / 0";
}

function show(node, on) { node.classList.toggle("hidden", !on); }

// ---- Flow ------------------------------------------------------------------

async function newQuestion() {
  state.phase = "loading";
  state.current = null;
  el.result.innerHTML = "";
  el.snippet.textContent = "";
  el.guess.value = "";
  el.guess.disabled = true;
  show(el.submitBtn, true);
  show(el.nextBtn, false);
  el.submitBtn.disabled = true;
  el.status.textContent = "Loading verse…";

  let n = parseInt(el.wordCount.value, 10);
  if (!Number.isFinite(n) || n < 1) n = 5;

  const source = window.PARSHIOT[Math.floor(Math.random() * window.PARSHIOT.length)];

  try {
    const words = await fetchParshaWords(source);
    const count = Math.min(n, words.length);
    const start = Math.floor(Math.random() * (words.length - count + 1));
    const snippet = words.slice(start, start + count).join(" ");

    state.current = source;
    state.snippet = snippet;
    state.phase = "question";

    el.snippet.textContent = snippet;
    el.status.textContent = "Which parsha is this from? Pick one and press Enter.";
    el.guess.disabled = false;
    el.submitBtn.disabled = false;
    el.guess.focus();
  } catch (err) {
    state.phase = "idle";
    el.status.textContent =
      "Could not load text from Sefaria. Check your connection and try again. " +
      "(" + err.message + ")";
  }
}

function submitGuess() {
  if (state.phase !== "question") return;
  const choice = el.guess.value;
  if (!choice) {
    el.status.textContent = "Pick a parsha first, then press Enter.";
    return;
  }

  const correct = choice === state.current.en;
  state.score.total += 1;
  if (correct) state.score.correct += 1;
  setScore();

  const truth = state.current;
  const guessed = window.PARSHIOT.find((p) => p.en === choice);
  el.result.innerHTML =
    `<div class="verdict ${correct ? "right" : "wrong"}">` +
      (correct ? "✓ Correct!" : "✗ Not quite.") +
    `</div>` +
    `<div class="answer">It's <strong>${truth.en}</strong> ` +
      `<span class="he">${truth.he}</span> ` +
      `<span class="muted">(${truth.book})</span></div>` +
    (correct ? "" :
      `<div class="answer muted">You guessed ${guessed.en} ` +
      `<span class="he">${guessed.he}</span></div>`);

  state.phase = "answered";
  el.guess.disabled = true;
  show(el.submitBtn, false);
  show(el.nextBtn, true);
  el.status.textContent = "Press Enter for the next one.";
  el.nextBtn.focus();
}

// ---- Wiring ----------------------------------------------------------------

el.newBtn.addEventListener("click", newQuestion);
el.submitBtn.addEventListener("click", submitGuess);
el.nextBtn.addEventListener("click", newQuestion);

// Enter submits a guess, or advances after answering.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  if (state.phase === "question") { e.preventDefault(); submitGuess(); }
  else if (state.phase === "answered") { e.preventDefault(); newQuestion(); }
});

(async function init() {
  populateGuessOptions();
  setScore();
  el.status.textContent = "Loading parsha data…";
  await preloadLocalData();
  el.status.textContent = 'Set the number of words, then press "New verse" to begin.';
})();
