#!/usr/bin/env node
// Builds songs.json from:
//   1. data/curated.json  — hand-picked songs (always kept, take priority)
//   2. Wikidata           — songs / singles / music videos that have a
//                           YouTube video ID (P1651), a publication date (P577)
//                           and a performer (P175)
// Each Wikidata candidate is checked against YouTube's oEmbed endpoint so only
// videos that exist and allow embedding make it into the pool.
//
// Usage:  node tools/build-songs.mjs [--min-links 8]
//   --min-links  minimum number of Wikipedia language editions that have an
//                article on the song. Higher = fewer, better-known songs.

import { readFile, writeFile } from "node:fs/promises";

const ROOT = new URL("../", import.meta.url);
const UA = "year-to-beat-songlist/0.1 (song pool builder)";
const THIS_YEAR = new Date().getFullYear();
const DEFAULT_START = 30; // seconds into the video to begin playback

const argIdx = process.argv.indexOf("--min-links");
const MIN_LINKS = argIdx > -1 ? Number(process.argv[argIdx + 1]) : 8;

const TYPES = {
  Q134556: "single",
  Q7366: "song",
  Q193977: "music video",
};

// Videos whose YouTube title says they're not the actual music video.
const REJECT_TITLE = /\b(lyrics?|lyric video|official audio|audio only|visuali[sz]er|karaoke|instrumental|cover|live (at|from|in)|reaction|teaser|trailer|behind the scenes)\b/i;

// ---------------------------------------------------------------------------

async function sparql(query) {
  const url = "https://query.wikidata.org/sparql?query=" + encodeURIComponent(query);
  const res = await fetch(url, {
    headers: { Accept: "application/sparql-results+json", "User-Agent": UA },
  });
  if (!res.ok) throw new Error(`Wikidata ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).results.bindings;
}

async function fetchCandidates() {
  const items = new Map(); // QID -> { title, performers:Set, year, ytIds:Set, links }
  for (const [qid, label] of Object.entries(TYPES)) {
    process.stdout.write(`Querying Wikidata for ${label}s… `);
    const rows = await sparql(`
      SELECT ?item ?title ?yt ?date ?perfName ?links WHERE {
        ?item wdt:P31 wd:${qid} ;
              wdt:P1651 ?yt ;
              wdt:P577 ?date ;
              wdt:P175 ?perf ;
              wikibase:sitelinks ?links .
        FILTER(?links >= ${MIN_LINKS})
        ?item rdfs:label ?title . FILTER(LANG(?title) = "en")
        ?perf rdfs:label ?perfName . FILTER(LANG(?perfName) = "en")
      }`);
    console.log(rows.length, "rows");

    for (const r of rows) {
      const id = r.item.value.split("/").pop();
      const year = new Date(r.date.value).getUTCFullYear();
      if (!(year >= 1900 && year <= THIS_YEAR)) continue;
      const it = items.get(id) ?? {
        title: r.title.value, performers: new Set(), year, ytIds: new Set(),
        links: Number(r.links.value),
      };
      it.performers.add(r.perfName.value);
      it.ytIds.add(r.yt.value);
      it.year = Math.min(it.year, year); // earliest date = original release
      items.set(id, it);
    }
  }
  return [...items.values()];
}

async function checkEmbed(ytId) {
  const url = `https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${ytId}`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (!res.ok) return null; // 401 = embedding disabled, 400/404 = gone
    return (await res.json()).title ?? "";
  } catch {
    return null;
  }
}

// Run async fn over items with limited concurrency.
async function pool(list, limit, fn) {
  const out = new Array(list.length);
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < list.length) {
      const i = next++;
      out[i] = await fn(list[i]);
      if (++done % 25 === 0) process.stdout.write(`\r  checked ${done}/${list.length}`);
    }
  }));
  process.stdout.write(`\r  checked ${list.length}/${list.length}\n`);
  return out;
}

const key = (artist, title) =>
  (artist + "|" + title).toLowerCase().normalize("NFKD").replace(/[^a-z0-9|]/g, "");

// ---------------------------------------------------------------------------

const curated = JSON.parse(await readFile(new URL("data/curated.json", ROOT), "utf8"));
const seenIds = new Set(curated.map((s) => s.id));
const seenKeys = new Set(curated.map((s) => key(s.artist, s.title)));

const candidates = (await fetchCandidates())
  .filter((c) => !seenKeys.has(key([...c.performers][0], c.title)))
  .sort((a, b) => b.links - a.links);

console.log(`Checking ${candidates.length} candidates against YouTube…`);
const checked = await pool(candidates, 8, async (c) => {
  for (const id of c.ytIds) {
    if (seenIds.has(id)) return null;
    const ytTitle = await checkEmbed(id);
    if (ytTitle !== null && !REJECT_TITLE.test(ytTitle)) return { c, id };
  }
  return null;
});

const added = [];
for (const hit of checked) {
  if (!hit || seenIds.has(hit.id)) continue;
  const { c, id } = hit;
  const artist = [...c.performers].join(" & ");
  if (seenKeys.has(key(artist, c.title))) continue;
  seenIds.add(id);
  seenKeys.add(key(artist, c.title));
  added.push({ id, artist, title: c.title, year: c.year, start: DEFAULT_START });
}

const songs = [...curated, ...added].sort((a, b) => a.year - b.year || a.artist.localeCompare(b.artist));
await writeFile(
  new URL("songs.json", ROOT),
  "[\n" + songs.map((s) => "  " + JSON.stringify(s)).join(",\n") + "\n]\n",
);

const byDecade = {};
for (const s of songs) byDecade[Math.floor(s.year / 10) * 10 + "s"] = (byDecade[Math.floor(s.year / 10) * 10 + "s"] ?? 0) + 1;
console.log(`\nWrote songs.json: ${curated.length} curated + ${added.length} from Wikidata = ${songs.length} songs`);
console.log(byDecade);
