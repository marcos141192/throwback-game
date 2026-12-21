# Daily Games + Throwback + Sooner or Later

This project has three pages:

- **Daily Games** (`index.html`): a home page that lists daily games to play, with a tick for each one you've played today.
- **Throwback** (`throwback.html`): a browser game where five music videos play one after another and you guess the year each song was released. The closer your guess, the more points you score, up to 5000 in total.
- **Sooner or Later** (`timeline.html`): a timeline game. You start with one card and its year, then place eight movies or songs on the timeline in order of release, without seeing their years. Its **Listen** mode plays each song instead of showing it.

## Daily Games page

The home page lists the two games in this project first, then external daily games grouped by topic:

| Game | Topic | Link |
|---|---|---|
| Throwback | Music | `throwback.html` (this project) |
| Sooner or Later | Movies and music | `timeline.html` (this project) |
| Bandle | Music | https://bandle.app/menu |
| Crosstune | Music | https://crosstune.io/ |
| Year To Beat | Music | https://yeartobeat.com/ |
| Framed | Movies | https://framed.wtf/ |
| Movie Timeliner | Movies | https://www.movietimeliner.com/ |
| MovieGrid | Movies | https://moviegrid.io/ |
| Krillion | Puzzles | https://krillion.io/ |

- External games open in a new tab. They're run by their own sites; this page only links to them.
- Opening a game ticks it off as played today, and the progress bar at the top counts how many you've played. Click a game's circle to tick or untick it without opening it.
- Ticks are saved in your browser's local storage, so they're per browser and per device. They reset automatically the next day.

### Adding or removing a game

Edit the `GAMES` list in the `<script>` at the bottom of `index.html`. Each entry looks like this:

```js
{ id: "framed", category: "Movies", url: "https://framed.wtf/",
  name: "Framed", desc: "Guess the movie from a handful of frames." },
```

- `id`: a unique short name, used to remember the tick
- `category`: the heading the game appears under. A new category gets its own heading automatically; add a colour for it in `CATEGORY_COLORS` or it shows grey.
- `url`, `name`, `desc`: the link, title and one-line description on the card
- Games in this project also have `local: true`, which puts them in the top "Play here" row, plus `logo` (the title as HTML, for the two-colour look), `color` and `ink` (the button's background and text colours).

## Sooner or Later: how to play

1. Pick **Movies**, **Songs** or **Listen**, then **Play today's deck** or **Practice with a random deck**.
2. The timeline starts with one card in the middle, with its year shown.
3. Above the timeline is the card to place. You see its title and its director or artist, but not its year.
4. **Drag the card onto the timeline** and drop it where you think it belongs.
   - While you drag, a "Drop here" gap opens in the timeline under the card, and the cards around it slide apart to make room. Move along the timeline and the gap follows. The text under the timeline says where it will land ("Drop to place it between 1987 and 1997").
   - Dragging near the end of the timeline scrolls it on a computer, or scrolls the page on a phone.
   - To cancel, drop the card away from the timeline or press **Esc**.
   - Dragging works with a mouse, a trackpad or a finger.
   - **Or click a gap instead.** This also works with the keyboard (Tab to a gap, then Enter).
   - **On a computer**, the card to place is centred above the timeline, and the whole game is centred on the screen. The timeline runs left to right, earliest on the left, and the gaps are **+** buttons between the cards. Hovering one shows where it is under the timeline. The timeline uses the full width of the window, and the cards shrink to fit, so a full deck of 9 is visible without scrolling: full size (168 pixels wide) on a 1920-pixel-wide window, about 120 on a 1280-pixel one. Card text scales down with the card. Only on windows narrower than about 950 pixels, where cards would get smaller than 84 pixels, does the timeline scroll sideways instead (mouse wheel, trackpad or scrollbar).
   - **On a phone** (or a window narrower than 821 pixels), the card to place stays pinned at the top of the screen, the timeline runs top to bottom, and each gap is labelled, such as "Between 1987 and 1997".
5. The card moves to its real place on the timeline and its year is revealed. A green year means you placed it right; red means you didn't. A wrong card still lands in its correct spot, so the timeline is always in order.
6. After eight cards, you see your score out of 8 and a row of 🟩🟥 squares. **Copy result** copies that to share.

### Rules and details

- **Every card in a deck has a different year**, so each card has exactly one correct spot.
- **The starting card** is the middle year of the deck's nine cards, so the timeline grows both earlier and later.
- **Today's deck** is the same for everyone on the same day. It's picked by a random number generator seeded with the date and the mode, from the same `movies.json` or `songs.json`. Rebuilding either file changes the daily decks.
- **Your daily progress is saved** in your browser after each card. A reload picks up where you left off instead of giving you a new deck. Once you've finished, the start screen shows today's score and "See today's result" reopens it.
- **Practice decks** are random every time and aren't saved.
- **Song cards** show the YouTube video's thumbnail, the title, the artist and the year.
- **Movie cards** are the film's poster, filling the whole card, with only the title and year on a see-through dark strip along the bottom. Films without a poster show a coloured tile with their initials instead (see "Movie posters" below). The card you're placing shows "????" instead of its year.
- **Click any movie card**, or press Enter on it, to see its poster bigger. This includes the card you're placing; dragging it still places it. The year stays hidden in the preview until the card is placed. Close the preview with ×, Esc or a click outside it.
- Each mode (Movies, Songs, Listen) has its own daily deck and its own saved progress.

### Listen mode

Listen mode uses the same song list, but the card you're placing is a **mystery song**: you hear it, without its title, artist or thumbnail.

- A 30-second preview starts playing as each card comes up and loops until you place it. Use the play/pause button and volume slider on the card; the volume is remembered.
- Once you place the card, its title and artist are revealed in the message at the bottom and on the timeline, and the next song starts.
- **The previews come from Apple's free iTunes Search API**, not YouTube. YouTube's embedding rules don't allow a hidden player, so playing the music video's sound without showing the video isn't allowed.
- When the game builds a deck, it searches iTunes for each candidate song and keeps only the ones it can match to the original recording. It checks that the artist and title match, and skips live versions, remixes, covers, karaoke and instrumentals. Songs without a match are skipped, which usually means about 12 searches to fill a deck of 9.
- Each search result is saved in your browser (including "no match"), so a song is only searched once and later decks start faster.

## Throwback: how to play

1. Click **I'm ready**. The first music video starts playing behind the page.
2. Use the slider in the top-right corner to change the volume, or click the speaker icon to mute.
3. Type a 4-digit year in the box at the bottom of the screen and press **Enter**.
4. Your guess appears in large tiles over the video. Each digit flips to **green** if it and every digit before it are correct, or to **yellow** showing the correct digit otherwise. Once one digit is wrong, every digit after it is yellow: guessing 2024 for 2014 gives green 2 0, then yellow 1 4. The real year, song, artist and your points for the round appear under it.
5. After five rounds, the end screen shows your total out of 5000 and how each round went.

### Scoring

Each round is worth up to 1000 points. Points fall smoothly the further off your guess is:

| Years off | Points |
|-----------|--------|
| 0         | 1000   |
| 1         | ~850   |
| 3         | ~610   |
| 5         | ~435   |
| 10        | ~190   |
| 20        | ~36    |

The formula is `round(1000 × e^(−years off / 6))`, in `scoreFor()` in `app.js`.

## Running it

The pages have to be served over HTTP. If you open `throwback.html` directly from disk (`file://`), YouTube refuses to play the embedded videos and the browser blocks the page from loading `songs.json`.

From the project folder:

```bash
python -m http.server 8765
```

Then open <http://localhost:8765> for the Daily Games page. To go straight to a game, open <http://localhost:8765/throwback.html> or <http://localhost:8765/timeline.html>.

Any static file server works, for example `npx serve`. There's nothing to install and no build step for the game itself. You need an internet connection, because the videos stream from YouTube and the fonts load from Google Fonts.

If the server fails with `PermissionError: [WinError 10013]`, another program is already using the port. Pick a different number, for example `python -m http.server 8080`.

## Project layout

```
index.html              Daily Games home page (game list, ticks, styles and script all in one file)
throwback.html          Throwback page markup and styles
app.js                  Throwback game logic (YouTube player, rounds, scoring, screens)
timeline.html           Sooner or Later page markup and styles
timeline.js             Sooner or Later game logic (decks, placing cards, daily progress)
songs.json              Song pool used by both games (generated by the script; don't edit by hand)
movies.json             Movie pool for Sooner or Later (generated by the script; don't edit by hand)
data/curated.json       Hand-picked songs (edit this one)
tools/build-songs.mjs   Script that builds songs.json
tools/build-movies.mjs  Script that builds movies.json
```

Each movie entry looks like this (`id` is the film's Wikidata ID):

```json
{"id": "Q220394", "title": "The Birth of a Nation", "director": "D. W. Griffith", "year": 1915, "poster": "commons:Birth of a Nation theatrical poster.jpg"}
```

Each song entry looks like this:

```json
{"id": "fJ9rUzIMcZQ", "artist": "Queen", "title": "Bohemian Rhapsody", "year": 1975, "start": 45}
```

- `id`: the YouTube video ID, the part after `watch?v=` in the URL
- `year`: the year the song was first released
- `start`: how many seconds into the video playback starts, used to skip long intros

## Where the songs come from

The game draws 5 songs at random from `songs.json`. That file is built from two sources:

1. **`data/curated.json`**: a hand-picked list of 41 well-known songs. These are always included and take priority over Wikidata if a song appears in both.
2. **[Wikidata](https://www.wikidata.org)**: a free, open database with a public query service that needs no API key. Many song entries list the official YouTube video ID (property P1651), the release date (P577) and the artist (P175).

The game never calls Wikidata itself. Everything is fetched once by the build script, so the game stays fast and keeps working if Wikidata is down.

## The build script

```bash
node tools/build-songs.mjs --min-links 8
```

It needs Node 18 or later and no extra packages, and takes a few minutes to run. Here's what it does:

1. Asks Wikidata for every **single**, **song** and **music video** that has a YouTube video ID, a release date and an English name for the song and the artist.
2. Keeps only songs that have an article in at least `--min-links` Wikipedia languages (default 8). This is the only popularity filter. Raise the number for fewer, better-known songs, or lower it for more obscure ones.
3. Uses the **earliest** release date listed as the song's year.
4. Checks each video against YouTube's oEmbed endpoint to confirm it still exists and can be embedded. It skips videos whose YouTube title says they're lyric, audio-only, visualiser, live, cover, karaoke or instrumental versions. If a song has several YouTube IDs, it tries each one until one passes.
5. Drops songs already in `data/curated.json`, matching on the video ID or on artist and title.
6. Writes `songs.json`: the hand-picked songs plus everything from Wikidata, sorted by year. It also prints how many songs there are from each decade.

The last run produced **3,773 songs**: 41 hand-picked and 3,732 from Wikidata.

### Adding or fixing a song

- To add a song, or to correct one from Wikidata (wrong year, bad start time), add it to `data/curated.json` and rerun the script. Hand-picked entries win over Wikidata ones.
- Don't edit `songs.json` by hand: the next run of the script overwrites it.

## The movie list

```bash
node tools/build-movies.mjs --min-links 40
```

This asks Wikidata for every film with an English title, a release date and an article in at least `--min-links` Wikipedia languages (default 40). It takes about a minute and writes `movies.json`. The year is the earliest release date Wikidata lists, which is usually the premiere. The director is included when Wikidata has one.

The last run produced **1,293 films**, from 1915 to 2025. Most are from the 1990s onward: 146 from the 1990s, 311 from the 2000s and 329 from the 2010s.

Lowering `--min-links` below about 35 gives more films, but the query may hit Wikidata's 60-second limit and fail. The script retries twice before giving up.

### Movie posters

The script adds a poster to each film when it can find one, from two sources:

1. **TMDB (The Movie Database)**, used if you give the script an API key. It covers nearly every film. The script looks each film up by its Wikidata ID, so there's no guessing by title.
2. **Wikimedia Commons**, as a fallback. These are free-licensed posters that Wikidata links to a film, mostly for older films. No key is needed.

Films with neither show a coloured tile with the film's initials instead.

**Without a key**, the last run found Commons posters for **121 of 1,293 films**. To get TMDB posters:

1. Create a free account at <https://www.themoviedb.org/signup>.
2. In your account settings, open **API** and request an API key. Choose the developer / personal option.
3. Run the script with the key. Either the "API Key" or the longer "API Read Access Token" works.

   PowerShell:
   ```powershell
   $env:TMDB_API_KEY = "paste-your-key-here"; node tools/build-movies.mjs
   ```
   Git Bash / macOS / Linux:
   ```bash
   TMDB_API_KEY=paste-your-key-here node tools/build-movies.mjs
   ```

The key is used only while the script runs. It isn't saved anywhere and never goes into the web page; `movies.json` only stores each poster's image path. The posters then load straight from TMDB's image server (`image.tmdb.org`), which needs no key.

If you later run the script **without** the key, it keeps the TMDB posters already in `movies.json` and refreshes everything else.

In `movies.json`, `poster` is either `"tmdb:/abc123.jpg"` (a TMDB image path) or `"commons:File name.jpg"` (a Wikimedia Commons file name). It's left out when there's no poster.

**Credits:** TMDB's terms require crediting them, so the Sooner or Later start screen says: "This product uses the TMDB API but is not endorsed or certified by TMDB." The bigger poster preview credits each poster's source and, for Commons, links to the file page, which has the licence.

## Fallbacks

| Problem | What happens |
|---|---|
| A video can't be played (removed, blocked in your country, embedding turned off) | The game swaps in another random song that isn't already in this game and plays that instead. |
| The browser blocks playback with sound | After 2.5 seconds the video plays muted instead. Raise the volume slider to turn the sound on. |
| The video ends before you guess | It loops back to its start time. |
| `songs.json` can't be loaded (page opened from disk, or the file is missing) | The start screen shows an error instead of the **I'm ready** button. |
| `songs.json` has fewer than 5 songs | Same error message. |
| YouTube's player can't be loaded (no internet, or blocked by an ad blocker or firewall) | The start screen shows "Couldn't reach YouTube". |
| A guess isn't a 4-digit year between 1900 and the current year | The guess box shakes and nothing is submitted. |
| Sooner or Later: `movies.json` or `songs.json` can't be loaded | The start screen shows an error under the mode buttons and the game doesn't start. |
| Sooner or Later: a song's video was removed from YouTube | The card shows YouTube's grey placeholder thumbnail; the title and artist are still there. |
| Sooner or Later: the browser blocks local storage (private mode, blocked site data) | The game still works, but daily progress isn't saved, so a reload starts today's deck over. |
| Listen mode: Apple's search limits requests (about 20 a minute) | The start screen says so and asks you to wait a minute. Searches already made are saved and don't count again. |
| Listen mode: iTunes can't be reached, or not enough songs have previews | The start screen shows an error and the game doesn't start. |
| Listen mode: a preview won't play | The card switches to showing the song's title, artist and thumbnail, so you can still place it. |
| Listen mode: the browser blocks audio from starting on its own | The card shows a play button; press it to start the song. |

## Limitations

- **YouTube's own overlays.** The video is zoomed in slightly to hide most of YouTube's controls, but a pause icon or the video title can still flash up, and the title can give the answer away. Captions or lyrics may also show if your YouTube settings turn them on or they're part of the video. The page can't hide anything inside YouTube's player.
- **Some songs are obscure.** With `--min-links 8`, many lesser-known songs are included, so some rounds are hard.
- **More recent songs than old ones.** The pool has roughly 1,400 songs from the 2010s, 1,000 from the 2000s, 570 from the 1990s, 320 from the 1980s, 105 from the 1970s and under 60 from before 1970.
- **Release years aren't always the right one.** Years are the original release date (the hand-picked list) or the earliest date on Wikidata. A song that was re-released, remixed or a hit years after it first came out may have a year players disagree with. The Wikidata years haven't been checked one by one; a random sample of 30 was correct.
- **A fixed start time for Wikidata songs.** Every song from Wikidata starts 30 seconds in, which can land on an intro or a quiet part.
- **Videos can disappear.** YouTube videos get removed or blocked over time. The game swaps in a replacement while you play, and rerunning the build script clears out dead videos.
- **No scores are saved in Throwback.** There are no high scores or accounts, and a reload starts a new game. Sooner or Later saves only today's daily progress, in your browser.
- **Sooner or Later's daily deck isn't shared with friends through a server.** Everyone gets the same deck only if they have the same `movies.json` / `songs.json` and the same date in their own time zone.
- **Some movie years may be off by one.** A film shown at a festival one year and released the next gets the earlier year.
- **Most movie cards have no poster until you add a TMDB key.** Without one, only about 1 film in 10 has a (Commons) poster; the rest show an initials tile.
- **Posters can give the year away.** Many posters print a release date or copyright year in the small print, especially in the bigger preview.
- **Some Commons "posters" aren't posters.** A few are stills or landscape artwork, which get cropped to fit the card.
- **Movie cards on a phone crop the poster** to a short band, so the timeline doesn't get very long. Tap a card to see the whole poster.
- **Listen mode depends on Apple's service.** If iTunes changes or removes its free search API, Listen mode stops working; the other modes are unaffected. The preview may also be a different recording of the song, such as a remaster, even though the game filters out live versions and remixes.
- **Listen mode's daily deck can differ between people.** It also depends on which songs iTunes has previews for, which can vary by country.
- **Listen mode starts a little slower.** Building a deck needs about a dozen searches the first time.
- **Ticks on the Daily Games page don't know whether you finished.** Opening a game ticks it off; the page can't see inside the external sites. Ticks are also per browser, so they don't follow you to another device.
- **External game descriptions may go stale.** They're written by hand from each site's home page, and the sites can change their games or move.
- **Only tested in one browser.** It was tested in a Chromium-based browser, not on phones, Safari or Firefox.
