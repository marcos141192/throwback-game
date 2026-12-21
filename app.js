// Throwback — game logic.
// The song pool lives in songs.json (id = YouTube video ID, year = original
// single release, start = second the clip begins at).

let SONGS = [];
const ROUNDS = 5;
const MAX_PER_ROUND = 1000;
const THIS_YEAR = new Date().getFullYear();

// Score: 1000 for exact, decays smoothly (1 yr ≈ 850, 3 yrs ≈ 610, 5 ≈ 435, 10 ≈ 190).
const scoreFor = (guess, actual) =>
  Math.round(MAX_PER_ROUND * Math.exp(-Math.abs(guess - actual) / 6));

// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const els = {
  ready: $("ready-btn"), note: $("loading-note"), start: $("start"), end: $("end"),
  wrap: $("video-wrap"), form: $("guess-form"), input: $("year-input"),
  reveal: $("reveal"), tiles: $("tiles"), answer: $("answer"),
  roundNum: $("round-num"), score: $("score"), dots: $("dots"),
  volume: $("volume"), volBtn: $("vol-btn"), next: $("next-btn"),
};

let player = null;
let playerReady = false;
let queue = [];        // the songs for this game
let unused = [];       // fallback songs if one fails to embed
let round = 0;
let total = 0;
let results = [];
let muted = false;
let lastVolume = 60;
let watchdog = null;

function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newGame() {
  const s = shuffle(SONGS);
  queue = s.slice(0, ROUNDS);
  unused = s.slice(ROUNDS);
  round = 0; total = 0; results = [];
}

// ---------------------------------------------------------------------------
// YouTube player
// ---------------------------------------------------------------------------
function loadYouTubeApi() {
  const tag = document.createElement("script");
  tag.src = "https://www.youtube.com/iframe_api";
  tag.onerror = () => { els.note.textContent = "Couldn't reach YouTube. Check your connection and reload."; };
  document.head.appendChild(tag);
}

window.onYouTubeIframeAPIReady = () => {
  newGame();
  const first = queue[0];
  player = new YT.Player("player", {
    videoId: first.id,
    playerVars: {
      autoplay: 0, controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1,
      iv_load_policy: 3, modestbranding: 1, start: first.start,
    },
    events: {
      onReady: () => {
        playerReady = true;
        player.setVolume(lastVolume);
        els.ready.disabled = false;
        els.ready.textContent = "I'm ready";
      },
      onStateChange: (e) => {
        if (e.data === YT.PlayerState.ENDED) {
          player.seekTo(queue[round].start || 0, true);
          player.playVideo();
        }
        if (e.data === YT.PlayerState.PLAYING) clearTimeout(watchdog);
      },
      onError: () => swapBrokenSong(),
    },
  });
};

// A video refused to embed / was removed — replace it with an unused song.
function swapBrokenSong() {
  if (!unused.length) return;
  queue[round] = unused.shift();
  playSong(queue[round]);
}

function playSong(song) {
  player.loadVideoById({ videoId: song.id, startSeconds: song.start || 0 });
  applyVolume();
  // If the browser blocked playback with sound, fall back to muted playback.
  clearTimeout(watchdog);
  watchdog = setTimeout(() => {
    const st = player.getPlayerState();
    if (st !== YT.PlayerState.PLAYING && st !== YT.PlayerState.BUFFERING) {
      setMuted(true);
      player.playVideo();
    }
  }, 2500);
}

// ---------------------------------------------------------------------------
// Volume
// ---------------------------------------------------------------------------
const ICONS = {
  on: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>',
  off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/></svg>',
};

function applyVolume() {
  if (!playerReady) return;
  if (muted || lastVolume === 0) player.mute();
  else { player.unMute(); player.setVolume(lastVolume); }
  els.volBtn.innerHTML = (muted || lastVolume === 0) ? ICONS.off : ICONS.on;
}
function setMuted(m) {
  muted = m;
  els.volume.value = m ? 0 : lastVolume;
  applyVolume();
}
els.volume.addEventListener("input", () => {
  const v = +els.volume.value;
  muted = v === 0;
  if (v > 0) lastVolume = v;
  applyVolume();
});
els.volBtn.addEventListener("click", () => {
  if (muted && lastVolume === 0) lastVolume = 60;
  setMuted(!muted);
});
els.volBtn.innerHTML = ICONS.on;

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------
function startRound() {
  const song = queue[round];
  els.roundNum.textContent = round + 1;
  [...els.dots.children].forEach((d, i) => {
    d.className = i < round ? "done" : i === round ? "now" : "";
  });
  els.reveal.classList.remove("active");
  els.answer.classList.remove("show");
  document.body.classList.remove("revealing");
  els.form.classList.remove("hidden");
  els.input.value = "";
  els.input.focus();
  playSong(song);
}

els.ready.addEventListener("click", () => {
  if (!playerReady) return;
  els.start.classList.remove("active");
  els.end.classList.remove("active");
  document.body.classList.add("playing");
  els.wrap.classList.add("visible");
  els.score.textContent = "0";
  startRound();
});

els.input.addEventListener("input", () => {
  els.input.value = els.input.value.replace(/\D/g, "").slice(0, 4);
});

els.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const v = els.input.value;
  const guess = +v;
  if (v.length !== 4 || guess < 1900 || guess > THIS_YEAR) {
    els.form.classList.remove("shake");
    void els.form.offsetWidth;
    els.form.classList.add("shake");
    return;
  }
  reveal(guess);
});

function reveal(guess) {
  const song = queue[round];
  const pts = scoreFor(guess, song.year);
  total += pts;
  results.push({ song, guess, pts });

  els.form.classList.add("hidden");
  els.input.blur();
  document.body.classList.add("revealing");

  const g = String(guess), a = String(song.year);
  els.tiles.innerHTML = "";
  // A digit is only green if it and every digit before it match:
  // 2024 vs 2014 → the final 4 is yellow, since the decade is already wrong.
  let onTrack = true;
  [...g].forEach((d, i) => {
    onTrack = onTrack && d === a[i];
    const t = document.createElement("div");
    t.className = "tile " + (onTrack ? "ok" : "ko");
    t.innerHTML = `<div class="face front">${d}</div><div class="face back">${a[i]}</div>`;
    els.tiles.appendChild(t);
    setTimeout(() => t.classList.add("flip"), 450 + i * 300);
  });

  $("ans-song").textContent = song.title;
  $("ans-artist").textContent = song.artist;
  $("ans-year").textContent = song.year;
  $("ans-pts").textContent = (pts === MAX_PER_ROUND ? "Perfect! " : "") + "+" + pts;
  els.next.textContent = round === ROUNDS - 1 ? "See final score" : "Next song";
  els.reveal.classList.add("active");

  setTimeout(() => {
    els.answer.classList.add("show");
    countUp(els.score, total - pts, total, 700);
    els.next.focus();
  }, 450 + 3 * 300 + 650);
}

function countUp(el, from, to, ms) {
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

els.next.addEventListener("click", () => {
  round++;
  if (round < ROUNDS) startRound();
  else showEnd();
});

function showEnd() {
  clearTimeout(watchdog);
  player.pauseVideo();
  document.body.classList.remove("playing", "revealing");
  els.wrap.classList.remove("visible");
  els.reveal.classList.remove("active");

  $("final-score").textContent = total;
  const pct = total / (ROUNDS * MAX_PER_ROUND);
  $("verdict").textContent =
    pct >= .9 ? "Walking music encyclopedia." :
    pct >= .7 ? "Seriously good ears." :
    pct >= .5 ? "Solid — you know your decades." :
    pct >= .3 ? "Not bad. Time for a playlist deep-dive." :
                "The radio misses you.";
  $("recap").innerHTML = results.map(r => `
    <li>
      <div class="t">${esc(r.song.title)} <span>· ${esc(r.song.artist)}</span></div>
      <div class="y">${r.guess} → ${r.song.year}</div>
      <div class="p">${r.pts}</div>
    </li>`).join("");
  els.end.classList.add("active");
}

$("again-btn").addEventListener("click", () => {
  newGame();
  els.ready.click();
});

function esc(s) {
  return s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function init() {
  try {
    const res = await fetch("songs.json");
    if (!res.ok) throw new Error(res.status);
    SONGS = await res.json();
    if (SONGS.length < ROUNDS) throw new Error("not enough songs");
  } catch (err) {
    els.note.textContent = "Couldn't load songs.json. Serve this folder over HTTP and reload.";
    return;
  }
  loadYouTubeApi();
}

init();
