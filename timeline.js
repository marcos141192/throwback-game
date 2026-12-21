// Sooner or Later — place cards on a timeline in order of release year.
//
// A deck is 1 starting card (year shown, the median year of the deck) plus
// DECK_SIZE cards to place. All cards in a deck have different years, so every
// card has exactly one correct spot. The daily deck is picked with a random
// generator seeded by the date and mode, so it's the same for everyone that day.
//
// Listen mode uses the song list, but you hear a 30-second preview instead of
// seeing the title and artist. Previews come from Apple's iTunes Search API.

const DECK_SIZE = 8;

const MODES = {
  movies: { label: "Movies", icon: "🎬", file: "movies.json", noun: "movie", plural: "movies",
            blurb: `Place ${DECK_SIZE} movies by release year.` },
  songs:  { label: "Songs",  icon: "🎵", file: "songs.json",  noun: "song",  plural: "songs",
            blurb: `Place ${DECK_SIZE} songs by release year.` },
  listen: { label: "Listen", icon: "🎧", file: "songs.json",  noun: "song",  plural: "songs", listen: true,
            blurb: `Hear ${DECK_SIZE} songs without their title or artist, and place them by ear.` },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const pad = (n) => String(n).padStart(2, "0");
const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const dailyKey = (mode) => `sooner-or-later:${mode}:${dateKey()}`;

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------
const pools = {}; // by file name
async function loadPool(mode) {
  const file = MODES[mode].file;
  if (!pools[file]) {
    const res = await fetch(file);
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
    pools[file] = await res.json();
  }
  return pools[file];
}

function shuffledOrder(n, rng) {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

// Pick DECK_SIZE + 1 items with distinct years. `accept` can reject an item
// (async), e.g. a song with no audio preview; it's checked a few at a time.
async function buildDeck(pool, rng, accept = null, onProgress = () => {}) {
  const order = shuffledOrder(pool.length, rng);
  const years = new Set();
  const picked = [];
  const need = DECK_SIZE + 1;

  if (!accept) {
    for (const i of order) {
      if (years.has(pool[i].year)) continue;
      years.add(pool[i].year);
      picked.push(pool[i]);
      if (picked.length === need) break;
    }
  } else {
    let k = 0;
    while (picked.length < need && k < order.length) {
      // Next batch of candidates with years we don't have yet.
      const batch = [];
      const batchYears = new Set();
      while (batch.length < 4 && k < order.length) {
        const item = pool[order[k++]];
        if (years.has(item.year) || batchYears.has(item.year)) continue;
        batchYears.add(item.year);
        batch.push(item);
      }
      const oks = await Promise.all(batch.map(accept));
      batch.forEach((item, j) => { // keep candidate order so daily decks are stable
        if (oks[j] && picked.length < need && !years.has(item.year)) { years.add(item.year); picked.push(item); }
      });
      onProgress(picked.length, need);
    }
    if (picked.length < need) throw new Error("couldn't find enough songs with previews");
  }

  const byYear = [...picked].sort((a, b) => a.year - b.year);
  const anchor = byYear[Math.floor(byYear.length / 2)];
  return { anchor, cards: picked.filter((p) => p !== anchor) };
}

// ---------------------------------------------------------------------------
// Audio previews (Listen mode) — iTunes Search API, results cached per song.
// ---------------------------------------------------------------------------
const previewCache = store.get("sooner-or-later:previews") ?? {};
const saveCache = () => store.set("sooner-or-later:previews", previewCache);

const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/\(.*?\)|\[.*?\]/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
// Checked against the bracketed / " - " parts of a track name ("Shadow Moses (Live at…)"),
// so a song actually called "Live Forever" isn't rejected.
const NOT_ORIGINAL = /\b(live|remix|mix|karaoke|cover|instrumental|acoustic|tribute|sped up|slowed|re-?recorded|version)\b/i;
// Checked against the whole album name ("(Deluxe Version)" albums are fine).
const NOT_ORIGINAL_ALBUM = /\b(live|karaoke|tribute|made famous|originally performed|instrumental|remixes)\b/i;
const extras = (name = "") => (name.match(/\(.*?\)|\[.*?\]|\s-\s.*$/g) ?? []).join(" ");

function pickPreview(results, song) {
  const title = norm(song.title);
  const artists = song.artist.split(/\s*&\s*|\s*,\s*|\s+(?:ft|feat)\.?\s+/i).map(norm).filter(Boolean);
  const match = results.find((r) => {
    if (!r.previewUrl || NOT_ORIGINAL.test(extras(r.trackName)) || NOT_ORIGINAL_ALBUM.test(r.collectionName ?? "")) return false;
    const a = norm(r.artistName ?? "");
    const t = norm(r.trackName ?? "");
    return artists.some((x) => a.includes(x) || x.includes(a)) && (t === title || t.startsWith(title + " "));
  });
  return match?.previewUrl ?? null;
}

class RateLimited extends Error {}

async function findPreview(song) {
  if (song.id in previewCache) return previewCache[song.id];
  const term = `${song.artist.split(/\s*&\s*/)[0]} ${song.title}`;
  const url = `https://itunes.apple.com/search?entity=song&limit=10&term=${encodeURIComponent(term)}`;
  const res = await fetch(url);
  if (res.status === 403 || res.status === 429) throw new RateLimited();
  if (!res.ok) throw new Error(`iTunes search: HTTP ${res.status}`);
  const preview = pickPreview((await res.json()).results ?? [], song);
  previewCache[song.id] = preview;
  saveCache();
  return preview;
}

const audio = new Audio();
audio.loop = true;
audio.volume = Number(store.get("sooner-or-later:volume") ?? 0.7);

function playPreview(song) {
  const url = previewCache[song.id];
  if (!url) return;
  if (audio.src !== url) audio.src = url;
  audio.currentTime = 0;
  audio.play().catch(() => {}); // blocked autoplay: the play button still works
}
function stopAudio() { audio.pause(); }

// ---------------------------------------------------------------------------
// Card rendering
// ---------------------------------------------------------------------------
function art(mode, item) {
  if (mode !== "movies") {
    return `<div class="art"><img src="https://i.ytimg.com/vi/${encodeURIComponent(item.id)}/mqdefault.jpg" alt="" loading="lazy"></div>`;
  }
  return `<div class="art monogram" style="--h:${hashStr(item.id) % 360}" aria-hidden="true">${esc(initials(item.title))}</div>`;
}
const subtitle = (mode, item) => (mode !== "movies" ? item.artist : item.director ? `Directed by ${item.director}` : "");
const initials = (title) => title.replace(/^(the|a|an)\s+/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

// Movie posters. movies.json stores "tmdb:/path.jpg" or "commons:File name.jpg".
function posterUrl(item, large = false) {
  const p = item.poster;
  if (p?.startsWith("tmdb:")) return `https://image.tmdb.org/t/p/${large ? "w780" : "w342"}${p.slice(5)}`;
  if (p?.startsWith("commons:")) return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(p.slice(8))}?width=${large ? 900 : 400}`;
  return null;
}
function posterCredit(item) {
  const p = item.poster;
  if (p?.startsWith("tmdb:")) return `Poster: <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">TMDB</a>`;
  if (p?.startsWith("commons:")) {
    const page = `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(p.slice(8).replace(/ /g, "_"))}`;
    return `Poster: <a href="${page}" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a> (see the file page for its licence)`;
  }
  return "";
}

// A movie card: the poster fills the card (the initials tile shows if there's no
// poster or it fails to load), with just the title and year on a see-through strip.
function movieCardInner(item, yearText) {
  const url = posterUrl(item);
  return `
    <div class="poster-fallback monogram" style="--h:${hashStr(item.id) % 360}" aria-hidden="true">${esc(initials(item.title))}</div>
    ${url ? `<img class="poster" src="${url}" alt="" loading="lazy" onerror="this.remove()">` : ""}
    <div class="caption"><span class="title">${esc(item.title)}</span><span class="year">${yearText}</span></div>`;
}

// Bigger poster preview. The year stays hidden for the card you're still placing.
function openPreview(item, revealYear) {
  const url = posterUrl(item, true);
  $("dlg-poster").innerHTML = url
    ? `<img src="${url}" alt="Poster for ${esc(item.title)}" onerror="this.outerHTML='<p class=dlg-missing>The poster couldn’t be loaded.</p>'">`
    : `<div class="dlg-fallback monogram" style="--h:${hashStr(item.id) % 360}" aria-hidden="true">${esc(initials(item.title))}</div>
       <p class="dlg-missing">No poster available for this film.</p>`;
  $("dlg-title").textContent = item.title;
  $("dlg-year").textContent = revealYear ? item.year : "????";
  $("dlg-credit").innerHTML = url ? posterCredit(item) : "";
  $("poster-dialog").showModal();
}
$("dlg-close").addEventListener("click", () => $("poster-dialog").close());
$("poster-dialog").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }); // click outside

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
let state = null;
// { mode, daily, deck, timeline: [{ item, status, fresh }], results: [bool], i, audioFailed }

let starting = false;
async function startGame(mode, daily, { resume = false } = {}) {
  if (starting) return;
  starting = true;
  stopAudio();
  const err = $("start-error");
  err.textContent = "";
  try {
    let pool;
    try { pool = await loadPool(mode); }
    catch (e) { throw new Error(`Couldn't load the ${MODES[mode].noun} list (${e.message}). Serve this folder over HTTP and reload.`); }

    const rng = daily ? mulberry32(hashStr(`${dateKey()}:${mode}`)) : Math.random;
    let deck;
    if (MODES[mode].listen) {
      showLoading(`Finding songs with previews… 0/${DECK_SIZE + 1}`);
      try {
        deck = await buildDeck(pool, rng, async (s) => !!(await findPreview(s)),
          (n, need) => showLoading(`Finding songs with previews… ${n}/${need}`));
      } catch (e) {
        throw new Error(e instanceof RateLimited
          ? "Apple's song search is limiting requests right now. Wait a minute and try again."
          : `Couldn't load song previews (${e.message}). Check your connection and try again.`);
      }
    } else {
      deck = await buildDeck(pool, rng);
    }

    state = { mode, daily, deck, timeline: [{ item: deck.anchor, status: "anchor" }], results: [], i: 0, audioFailed: false };

    // Replay saved daily progress, so a reload can't re-roll today's deck.
    if (daily && resume) {
      const saved = store.get(dailyKey(mode));
      for (const ok of saved?.results ?? []) commit(state.deck.cards[state.i], ok);
      state.timeline.forEach((c) => (c.fresh = false));
    }

    document.body.classList.add("playing");
    window.scrollTo({ top: 0 });
    render();
    if (MODES[mode].listen && state.i < deck.cards.length) playPreview(deck.cards[state.i]);
    hideLoading();
  } catch (e) {
    hideLoading();
    showStart();
    $("start-error").textContent = e.message;
  } finally {
    starting = false;
  }
}

function showLoading(msg) { const el = $("start-error"); el.classList.add("loading"); el.textContent = msg; }
function hideLoading() {
  const el = $("start-error");
  if (el.classList.contains("loading")) { el.classList.remove("loading"); el.textContent = ""; }
}

function showStart() {
  stopAudio();
  document.body.classList.remove("playing");
  renderStart();
  window.scrollTo({ top: 0 });
}

// Insert the card at its true position and record whether the guess was right.
function commit(item, ok) {
  const tl = state.timeline;
  let pos = tl.findIndex((c) => c.item.year > item.year);
  if (pos === -1) pos = tl.length;
  tl.forEach((c) => (c.fresh = false));
  tl.splice(pos, 0, { item, status: ok ? "ok" : "ko", fresh: true });
  state.results.push(ok);
  state.i++;
}

function place(slot) {
  if (!state || state.i >= state.deck.cards.length) return;
  const item = state.deck.cards[state.i];
  const tl = state.timeline;
  const ok = (slot === 0 || tl[slot - 1].item.year < item.year) &&
             (slot === tl.length || item.year < tl[slot].item.year);
  commit(item, ok);
  state.audioFailed = false;

  if (state.daily) store.set(dailyKey(state.mode), { results: state.results });

  const reveal = MODES[state.mode].listen ? ` — ${item.artist}, “${item.title}”` : "";
  toast((ok ? `Correct! ${item.year}` : `Not quite: it's from ${item.year}`) + reveal, ok ? "ok" : "ko");
  render();
  document.querySelector(".tcard.fresh")?.scrollIntoView(
    isHorizontal() ? { behavior: "smooth", block: "nearest", inline: "center" } : { behavior: "smooth", block: "center" });

  if (MODES[state.mode].listen) {
    if (state.i < state.deck.cards.length) playPreview(state.deck.cards[state.i]);
    else stopAudio();
  }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function render() {
  renderSide();
  renderTimeline();
}

function dotsHtml() {
  return `<div class="dots" aria-hidden="true">${state.deck.cards.map((_, i) =>
    `<i class="${i < state.results.length ? (state.results[i] ? "ok" : "ko") : i === state.i ? "now" : ""}"></i>`).join("")}</div>`;
}

const PLAY_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';

function listenCardHtml(item) {
  if (state.audioFailed) {
    // Fallback: the preview wouldn't play, so show the song instead.
    return `
      <div class="now-card draggable" style="margin-top:16px">
        ${art("songs", item)}
        <div>
          <div class="title">${esc(item.title)}</div>
          <div class="sub">${esc(item.artist)}</div>
          <div class="year-q" aria-label="Year hidden">????</div>
        </div>
      </div>
      <p class="hint" style="margin-top:14px">The preview couldn't play, so here's the song. Drag it onto the timeline, or click a gap.</p>`;
  }
  return `
    <div class="now-card listen-card draggable" style="margin-top:16px">
      <div class="art eq ${audio.paused ? "" : "on"}" id="eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      <div class="listen-body">
      <div class="player">
        <button class="play-btn" id="play-btn" aria-label="${audio.paused ? "Play" : "Pause"} preview">${audio.paused ? PLAY_ICON : PAUSE_ICON}</button>
        <div class="player-main">
          <div class="title">Mystery song</div>
          <div class="progress"><i id="audio-progress"></i></div>
        </div>
      </div>
      <label class="vol">Volume <input type="range" id="vol" min="0" max="1" step="0.05" value="${audio.volume}"></label>
      <div class="year-q" aria-label="Year hidden">????</div>
      </div>
    </div>
    <p class="hint" style="margin-top:14px">Listen, then drag the card onto the timeline (or click a gap). The title and artist are revealed once you place it.</p>`;
}

function renderSide() {
  const { mode, deck, i } = state;
  const m = MODES[mode];
  const label = `${m.icon} ${m.label} · ${state.daily ? "Today's deck" : "Practice"}`;

  if (i < deck.cards.length) {
    const item = deck.cards[i];
    $("side-panel").innerHTML = `
      <div class="panel-label"><span>${label}</span><span>Card ${i + 1} of ${deck.cards.length}</span></div>
      ${dotsHtml()}
      ${m.listen ? listenCardHtml(item) : mode === "movies" ? `
      <div class="now-card draggable movie-now" style="margin-top:16px">
        <div class="mcard" id="now-poster" tabindex="0" role="button" aria-label="${esc(item.title)}. Show a bigger poster">
          ${movieCardInner(item, "????")}
        </div>
        <p class="hint now-hint">Where does this movie go? Drag the poster onto the timeline, or click a gap. <br><br>Click the poster to see it bigger.</p>
      </div>` : `
      <div class="now-card draggable" style="margin-top:16px">
        ${art(mode, item)}
        <div>
          <div class="title">${esc(item.title)}</div>
          <div class="sub">${esc(subtitle(mode, item))}</div>
          <div class="year-q" aria-label="Year hidden">????</div>
        </div>
      </div>
      <p class="hint" style="margin-top:14px">Where does this ${m.noun} go? Drag it onto the timeline, or click a gap.</p>`}`;
    if (m.listen && !state.audioFailed) {
      $("play-btn").onclick = () => (audio.paused ? audio.play().catch(() => {}) : audio.pause());
      $("vol").oninput = (e) => { audio.volume = Number(e.target.value); store.set("sooner-or-later:volume", audio.volume); };
    }
    return;
  }

  // Finished
  const score = state.results.filter(Boolean).length;
  const total = deck.cards.length;
  const verdict =
    score === total ? "Flawless. You're a walking timeline." :
    score >= total - 2 ? "Great sense of time." :
    score >= total / 2 ? "Solid — a few slipped." :
    "Time is a flat circle. Try again!";
  $("side-panel").innerHTML = `
    <div class="panel-label"><span>${label}</span><span>Done</span></div>
    <div class="final">${score}<small> / ${total}</small></div>
    <p class="verdict">${verdict}</p>
    <div class="emoji" aria-label="${score} of ${total} correct">${shareGrid()}</div>
    <div class="end-actions">
      <button class="btn" id="copy-btn">Copy result</button>
      <button class="btn ghost" id="practice-btn">Practice ${m.label.toLowerCase()}</button>
      <button class="btn ghost" id="modes-btn">Other modes</button>
      <a class="btn ghost" href="./">All games</a>
    </div>`;
  $("copy-btn").onclick = copyResult;
  $("practice-btn").onclick = () => startGame(mode, false);
  $("modes-btn").onclick = showStart;
}

function renderTimeline() {
  const tl = state.timeline;
  const playing = state.i < state.deck.cards.length;
  const slot = (i) => {
    if (!playing) return `<div class="slot static"></div>`;
    const label = i === 0 ? `Before ${tl[0].item.year}` :
                  i === tl.length ? `After ${tl[tl.length - 1].item.year}` :
                  `Between ${tl[i - 1].item.year} and ${tl[i].item.year}`;
    // The pill label shows on the vertical (phone) timeline; the "+" on the horizontal (desktop) one.
    return `<button class="slot" data-slot="${i}" aria-label="Place ${label.toLowerCase()}" title="${label}">` +
           `<span class="slot-label" aria-hidden="true">${label}</span><span class="slot-plus" aria-hidden="true">+</span></button>`;
  };
  const card = (c, i) => state.mode === "movies" ? `
    <div class="tcard movie ${c.status}${c.fresh ? " fresh" : ""}" data-preview="${i}" tabindex="0" role="button"
         aria-label="${esc(c.item.title)}, ${c.item.year}${c.status === "anchor" ? ", starting card" : ""}. Show a bigger poster">
      ${movieCardInner(c.item, c.item.year)}
    </div>` : `
    <div class="tcard ${c.status}${c.fresh ? " fresh" : ""}">
      ${art(state.mode, c.item)}
      <div class="meta">
        ${c.status === "anchor" ? `<div class="tag">Starting card</div>` : ""}
        <div class="title">${esc(c.item.title)}</div>
        <div class="sub">${esc(subtitle(state.mode, c.item))}</div>
      </div>
      <div class="year">${c.item.year}</div>
    </div>`;

  let html = `<div class="edge"><span class="v">↑ Earlier</span><span class="h">Earlier</span></div>`;
  tl.forEach((c, i) => { html += slot(i) + card(c, i); });
  html += slot(tl.length) + `<div class="edge"><span class="v">Later ↓</span><span class="h">Later</span></div>`;
  $("timeline").innerHTML = html;
  $("slot-hint").innerHTML = playing ? "Drag the card onto the timeline, or click a <b>+</b> to place it there." : "";
}

const isHorizontal = () => getComputedStyle($("timeline")).flexDirection === "row";

$("timeline").addEventListener("click", (e) => {
  const s = e.target.closest("[data-slot]");
  if (s) return place(Number(s.dataset.slot));
  const m = e.target.closest(".tcard.movie");
  if (m) openPreview(state.timeline[Number(m.dataset.preview)].item, true);
});

// Keyboard: Enter / Space on a movie poster opens the bigger preview.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const m = e.target.closest?.(".tcard.movie, #now-poster");
  if (!m || !state) return;
  e.preventDefault();
  if (m.id === "now-poster") openPreview(state.deck.cards[state.i], false);
  else openPreview(state.timeline[Number(m.dataset.preview)].item, true);
});

// Desktop: say which gap the pointer / keyboard focus is on, since the "+" has no text.
const showSlotHint = (e) => {
  const s = e.target.closest("[data-slot]");
  if (s && !drag?.active && state && state.i < state.deck.cards.length) $("slot-hint").innerHTML = `Place it <b>${esc(s.title.toLowerCase())}</b>`;
};
$("timeline").addEventListener("mouseover", showSlotHint);
$("timeline").addEventListener("focusin", showSlotHint);

// ---------------------------------------------------------------------------
// Drag and drop (pointer events, so it works with a mouse and with touch).
// Drag the card being placed over the timeline: a gap opens where it would land
// and the cards around it slide apart. Drop to place it there.
// ---------------------------------------------------------------------------
let drag = null;
// { pointerId, startX, startY, x, y, active, source, ghost, index, placeholder, raf }

$("side-panel").addEventListener("pointerdown", (e) => {
  const card = e.target.closest(".now-card.draggable");
  if (!card || e.button !== 0 || drag) return;
  if (e.target.closest("button, input, a, label")) return; // let the player controls work
  if (!state || state.i >= state.deck.cards.length) return;
  drag = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY,
           active: false, source: card, ghost: null, index: null, placeholder: null, raf: 0 };
  e.preventDefault();
});

document.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.pointerId) return;
  drag.x = e.clientX;
  drag.y = e.clientY;
  if (!drag.active) {
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return; // still a click
    beginDrag();
  }
  moveGhost();
  updateDropTarget();
});
document.addEventListener("pointerup", (e) => { if (drag && e.pointerId === drag.pointerId) endDrag(true); });
document.addEventListener("pointercancel", (e) => { if (drag && e.pointerId === drag.pointerId) endDrag(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && drag) endDrag(false); });

function beginDrag() {
  drag.active = true;
  const item = state.deck.cards[state.i];
  const ghost = document.createElement("div");
  ghost.className = state.mode === "movies" ? "drag-ghost ghost-movie" : "drag-ghost";
  ghost.innerHTML = state.mode === "movies"
    ? `<div class="mcard">${movieCardInner(item, "????")}</div>`
    : MODES[state.mode].listen && !state.audioFailed
    ? `<div class="art eq on" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><div class="title">Mystery song</div>`
    : `${art(state.mode, item)}<div class="title">${esc(item.title)}</div>`;
  document.body.appendChild(ghost);
  drag.ghost = ghost;
  drag.source.classList.add("lifted");
  document.body.classList.add("dragging");
  drag.raf = requestAnimationFrame(autoScroll);
}

function moveGhost() {
  drag.ghost.style.transform = `translate(${drag.x - 90}px, ${drag.y - 50}px) rotate(-3deg)`;
}

// Work out which gap the pointer is over and open it.
function updateDropTarget() {
  const tl = $("timeline");
  const r = tl.getBoundingClientRect();
  const horizontal = isHorizontal();
  const reach = 140; // how far outside the timeline still counts as "over" it
  const over = drag.x > r.left - reach && drag.x < r.right + reach && drag.y > r.top - reach && drag.y < r.bottom + reach;
  if (!over) return setPlaceholder(null);

  // The gap index = how many placed cards are before the pointer.
  let index = 0;
  for (const c of tl.querySelectorAll(".tcard")) {
    const b = c.getBoundingClientRect();
    if (horizontal ? b.left + b.width / 2 < drag.x : b.top + b.height / 2 < drag.y) index++;
  }
  setPlaceholder(index);
}

function setPlaceholder(index) {
  if (index === drag.index) return;
  drag.index = index;

  const old = drag.placeholder;
  if (old) { // close the old gap, then remove it
    old.classList.remove("open");
    setTimeout(() => old.remove(), 200);
  }
  // The gap takes the place of that gap's "+" button, so it sits evenly between
  // the two cards around it (instead of next to the "+").
  $("timeline").querySelectorAll(".slot.collapsed").forEach((s) => s.classList.remove("collapsed"));
  drag.placeholder = null;
  if (index === null) { $("slot-hint").innerHTML = "Drop the card on the timeline to place it."; return; }

  const slotBtn = $("timeline").querySelector(`[data-slot="${index}"]`);
  const ph = document.createElement("div");
  ph.className = "tplaceholder";
  ph.textContent = "Drop here";
  slotBtn.after(ph);
  ph.getBoundingClientRect(); // so the opening animates
  ph.classList.add("open");
  slotBtn.classList.add("collapsed");
  drag.placeholder = ph;

  $("slot-hint").innerHTML = `Drop to place it <b>${esc(slotBtn.title.toLowerCase())}</b>`;
}

// Scroll the timeline (desktop) or the page (phone) when dragging near an edge.
function autoScroll() {
  if (!drag?.active) return;
  const edge = 70, speed = 14;
  if (isHorizontal()) {
    const tl = $("timeline");
    const r = tl.getBoundingClientRect();
    if (drag.y > r.top - 140 && drag.y < r.bottom + 140) {
      if (drag.x < r.left + edge) tl.scrollLeft -= speed;
      else if (drag.x > r.right - edge) tl.scrollLeft += speed;
    }
  } else {
    const top = document.querySelector(".side").getBoundingClientRect().bottom; // sticky card panel
    if (drag.y < top + edge) window.scrollBy(0, -speed);
    else if (drag.y > innerHeight - edge) window.scrollBy(0, speed);
  }
  updateDropTarget();
  drag.raf = requestAnimationFrame(autoScroll);
}

function endDrag(drop) {
  const d = drag;
  drag = null;
  if (!d.active) {
    // A click, not a drag: on a movie poster, open the bigger preview.
    if (drop && state.mode === "movies" && state.i < state.deck.cards.length) openPreview(state.deck.cards[state.i], false);
    return;
  }
  cancelAnimationFrame(d.raf);
  d.ghost.remove();
  d.source.classList.remove("lifted");
  document.body.classList.remove("dragging");
  if (drop && d.index !== null) {
    place(d.index); // re-renders the timeline, so the gap is replaced by the card
  } else {
    d.placeholder?.remove();
    renderTimeline(); // restore the hint text
  }
}

// Desktop: let a normal mouse wheel scroll the timeline sideways, until it reaches an end.
$("timeline").addEventListener("wheel", (e) => {
  const t = e.currentTarget;
  if (!isHorizontal() || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
  const atStart = t.scrollLeft <= 0 && e.deltaY < 0;
  const atEnd = t.scrollLeft + t.clientWidth >= t.scrollWidth - 1 && e.deltaY > 0;
  if (atStart || atEnd) return;
  t.scrollLeft += e.deltaY;
  e.preventDefault();
}, { passive: false });

// Keep the player UI in sync with the audio element.
const syncPlayer = () => {
  const btn = $("play-btn");
  if (btn) {
    btn.innerHTML = audio.paused ? PLAY_ICON : PAUSE_ICON;
    btn.setAttribute("aria-label", `${audio.paused ? "Play" : "Pause"} preview`);
  }
  $("eq")?.classList.toggle("on", !audio.paused);
};
audio.addEventListener("play", syncPlayer);
audio.addEventListener("pause", syncPlayer);
audio.addEventListener("timeupdate", () => {
  const bar = $("audio-progress");
  if (bar && audio.duration) bar.style.width = `${(100 * audio.currentTime) / audio.duration}%`;
});
audio.addEventListener("error", () => {
  if (state && MODES[state.mode].listen && state.i < state.deck.cards.length && audio.src) {
    state.audioFailed = true;
    renderSide();
  }
});

// ---------------------------------------------------------------------------
// Sharing / toast
// ---------------------------------------------------------------------------
const shareGrid = () => state.results.map((ok) => (ok ? "🟩" : "🟥")).join("");

async function copyResult() {
  const m = MODES[state.mode];
  const score = state.results.filter(Boolean).length;
  const when = state.daily ? new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "practice";
  const text = `Sooner or Later ${m.icon} ${m.label} (${when})\n${shareGrid()} ${score}/${state.deck.cards.length}`;
  try { await navigator.clipboard.writeText(text); toast("Result copied", "ok"); }
  catch { toast("Couldn't copy — select and copy it manually", "ko"); }
}

let toastTimer;
function toast(msg, kind = "") {
  const t = $("toast");
  t.textContent = msg;
  t.className = "show " + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = kind), 2400);
}

// ---------------------------------------------------------------------------
// Start screen
// ---------------------------------------------------------------------------
function renderStart() {
  $("modes").innerHTML = Object.entries(MODES).map(([key, m]) => {
    const saved = store.get(dailyKey(key));
    const n = saved?.results?.length ?? 0;
    const score = saved?.results?.filter(Boolean).length ?? 0;
    const status =
      n >= DECK_SIZE ? `<span class="status">Today: ${score}/${DECK_SIZE} ✓</span>` :
      n > 0 ? `<span class="status">In progress: ${n} of ${DECK_SIZE} placed</span>` :
      m.blurb;
    const cta = n >= DECK_SIZE ? "See today's result" : n > 0 ? "Continue today's deck" : "Play today's deck";
    return `
      <div class="mode">
        <h2>${m.icon} ${m.label}${m.listen ? ' <span class="new">New</span>' : ""}</h2>
        <p>${status}</p>
        <button class="btn" data-mode="${key}" data-daily="1">${cta}</button>
        <button class="practice" data-mode="${key}" data-daily="0">Practice with a random deck</button>
      </div>`;
  }).join("");
}

$("modes").addEventListener("click", (e) => {
  const b = e.target.closest("[data-mode]");
  if (b) startGame(b.dataset.mode, b.dataset.daily === "1", { resume: true });
});

renderStart();
