#!/usr/bin/env node
// Builds movies.json from Wikidata: films (Q11424) with an English title,
// a publication date (P577) and, where known, the director (P57).
// The year is the earliest publication date listed (usually the premiere).
//
// Posters:
//   - TMDB (The Movie Database), if TMDB_API_KEY is set: looked up by the film's
//     Wikidata ID. Accepts either a v3 "API Key" or a v4 "API Read Access Token".
//     The key is only used here, at build time; it never goes into the web page.
//   - Otherwise / as a fallback: a free-licensed poster from Wikimedia Commons,
//     when Wikidata links one (property P3383, "film poster").
//   Without a key, TMDB posters from the previous movies.json are kept.
//
// Usage:  node tools/build-movies.mjs [--min-links 40]
//   --min-links  minimum number of Wikipedia language editions with an article
//                on the film. Higher = fewer, better-known films. Below ~35 the
//                Wikidata query may time out (60-second server limit).

import { readFile, writeFile } from "node:fs/promises";

const ROOT = new URL("../", import.meta.url);
const UA = "year-to-beat-movielist/0.1 (movie pool builder)";
const THIS_YEAR = new Date().getFullYear();

const argIdx = process.argv.indexOf("--min-links");
const MIN_LINKS = argIdx > -1 ? Number(process.argv[argIdx + 1]) : 40;

const QUERY = `
SELECT ?item ?title ?date ?dirName ?links ?poster WHERE {
  ?item wdt:P31 wd:Q11424 ; wdt:P577 ?date ; wikibase:sitelinks ?links .
  FILTER(?links >= ${MIN_LINKS})
  ?item rdfs:label ?title . FILTER(LANG(?title) = "en")
  OPTIONAL { ?item wdt:P57 ?dir . ?dir rdfs:label ?dirName . FILTER(LANG(?dirName) = "en") }
  OPTIONAL { ?item wdt:P3383 ?poster }
}`;

async function sparql(query, attempts = 3) {
  const url = "https://query.wikidata.org/sparql?query=" + encodeURIComponent(query);
  for (let i = 1; ; i++) {
    const res = await fetch(url, { headers: { Accept: "application/sparql-results+json", "User-Agent": UA } });
    if (res.ok) return (await res.json()).results.bindings;
    if (i >= attempts) throw new Error(`Wikidata ${res.status}: ${(await res.text()).slice(0, 200)}`);
    console.log(`  Wikidata returned ${res.status}, retrying (${i}/${attempts - 1})…`);
    await new Promise((r) => setTimeout(r, 5000 * i));
  }
}

console.log(`Querying Wikidata for films with at least ${MIN_LINKS} Wikipedia articles…`);
const rows = await sparql(QUERY);

const films = new Map(); // QID -> { id, title, year, directors:Set }
for (const r of rows) {
  const id = r.item.value.split("/").pop();
  const year = new Date(r.date.value).getUTCFullYear();
  if (!(year >= 1880 && year <= THIS_YEAR)) continue;
  if (/^Q\d+$/.test(r.title.value)) continue; // no real English title
  const f = films.get(id) ?? { id, title: r.title.value, year, directors: new Set(), commons: null };
  f.year = Math.min(f.year, year);
  if (r.dirName) f.directors.add(r.dirName.value);
  if (r.poster && !f.commons) f.commons = decodeURIComponent(r.poster.value.split("/Special:FilePath/").pop());
  films.set(id, f);
}

// ---------------------------------------------------------------------------
// TMDB posters
// ---------------------------------------------------------------------------
const TMDB_KEY = process.env.TMDB_API_KEY?.trim();
const tmdbPosters = new Map(); // QID -> "/path.jpg" | null

if (TMDB_KEY) {
  const bearer = TMDB_KEY.startsWith("eyJ"); // v4 read-access tokens are JWTs
  const list = [...films.keys()];
  let done = 0, found = 0, next = 0;
  console.log(`Looking up ${list.length} posters on TMDB…`);

  async function lookup(qid, attempt = 1) {
    const url = `https://api.themoviedb.org/3/find/${qid}?external_source=wikidata_id` + (bearer ? "" : `&api_key=${encodeURIComponent(TMDB_KEY)}`);
    const res = await fetch(url, { headers: bearer ? { Authorization: `Bearer ${TMDB_KEY}` } : {} });
    if (res.status === 401) throw new Error("TMDB rejected the key (401). Check TMDB_API_KEY.");
    if (res.status === 429 && attempt < 5) {
      await new Promise((r) => setTimeout(r, 1000 * attempt));
      return lookup(qid, attempt + 1);
    }
    if (!res.ok) return null;
    return (await res.json()).movie_results?.[0]?.poster_path ?? null;
  }

  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < list.length) {
      const qid = list[next++];
      const path = await lookup(qid);
      tmdbPosters.set(qid, path);
      if (path) found++;
      if (++done % 50 === 0) process.stdout.write(`\r  ${done}/${list.length} checked, ${found} posters`);
    }
  }));
  console.log(`\r  ${list.length}/${list.length} checked, ${found} posters`);
} else {
  // Keep TMDB posters from the last build that had a key.
  try {
    for (const m of JSON.parse(await readFile(new URL("movies.json", ROOT), "utf8"))) {
      if (m.poster?.startsWith("tmdb:")) tmdbPosters.set(m.id, m.poster.slice(5));
    }
    console.log(`No TMDB_API_KEY set: keeping ${tmdbPosters.size} TMDB posters from the existing movies.json.`);
  } catch {
    console.log("No TMDB_API_KEY set and no existing movies.json: using Wikimedia Commons posters only.");
  }
}

// poster: "tmdb:/abc.jpg" (TMDB image path) or "commons:File name.jpg" (Wikimedia Commons file)
const posterFor = (f) =>
  tmdbPosters.get(f.id) ? `tmdb:${tmdbPosters.get(f.id)}` : f.commons ? `commons:${f.commons}` : undefined;

const movies = [...films.values()]
  .map((f) => ({ id: f.id, title: f.title, director: [...f.directors].sort().join(" & "), year: f.year, poster: posterFor(f) }))
  .sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));

await writeFile(
  new URL("movies.json", ROOT),
  "[\n" + movies.map((m) => "  " + JSON.stringify(m)).join(",\n") + "\n]\n",
);

const byDecade = {};
for (const m of movies) { const d = Math.floor(m.year / 10) * 10 + "s"; byDecade[d] = (byDecade[d] ?? 0) + 1; }
const nTmdb = movies.filter((m) => m.poster?.startsWith("tmdb:")).length;
const nCommons = movies.filter((m) => m.poster?.startsWith("commons:")).length;
console.log(`Wrote movies.json: ${movies.length} films, posters: ${nTmdb} from TMDB, ${nCommons} from Wikimedia Commons, ${movies.length - nTmdb - nCommons} without`);
console.log(byDecade);
