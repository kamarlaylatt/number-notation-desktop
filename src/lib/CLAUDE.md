# CLAUDE.md — src/lib

Pure domain logic. No React, no Tauri imports. **This is the only directory
with automated tests** (`music.test.ts`, `song-file.test.ts`, `metronome.test.ts`,
`key-preview.test.ts`, `recent-files.test.ts`, `pdf-export.test.ts`,
`html-export.test.ts`, `history.test.ts`,
`api.test.ts`, `support-prompt.test.ts`, `app-downloads.test.ts`,
`platform.test.ts`, run by `npm test`); anything
here should stay unit-testable in a plain Node environment.

One file here is a transport wrapper rather than pure logic — `api-client.ts`
(`fetch`). The pattern: push everything decidable *without* the transport into a
pure, tested neighbour (`api.ts`), and leave the wrapper itself untested. Follow
it rather than adding mocking infrastructure — there is none, deliberately.
`song-file.ts` used to fall in this bucket too (its `.sn` codec called into Rust
via `invoke`), but the codec is now plain JS (Web Streams
`CompressionStream`/`DecompressionStream`, no native dependency), so the whole
file — `encodeSongFile`/`decodeSongFile` included — is pure and tested.

> **When adding new modules or invariants here, update this file** — it's the
> reference for understanding what each file does and how they coordinate.

## Files and their one job each

- `music.ts` — the data model (`Chord`, `Bar`, `Section`, `MusicStructure`),
  key/degree math, and `renderArrangement()`. Also holds `ESSENTIAL_CHORDS`,
  the curated groups behind the chord sheet's Common tab (diatonic triads, the
  common sevenths `1⁷`/`1maj7`/`4⁷`/`5⁷`, and the borrowed
  `1m`/`2`/`♭3`/`3`/`4m`/`♭6`/`6`/`♭7` — parallel-minor colours plus the major
  II/III/VI secondary dominants; Triads follow pop-progression order
  `1`/`5`/`6m`/`3m`/`4`/`2m`, while Sevenths and Borrowed are ordered by
  root, C→B, natural before flat on the same letter) — plain
  `Chord[]` data with
  no UI knowledge, so `music.test.ts` golden-tests its rendered labels and
  checks for duplicates across all twelve keys plus Number mode. Note the
  entries render as `57` in Number mode (`5` + the `dom7` suffix), which is
  the app's established display for that chord everywhere, not a new
  ambiguity invented here.
- `song-file.ts` — the on-disk JSON shape (`SongFile`), its
  parser/normalizer/serializer, and the `.sn` binary container codec (custom
  magic header + raw DEFLATE via the Web Streams `CompressionStream`/
  `DecompressionStream` APIs — no native/Tauri dependency).
- `metronome.ts` — pure BPM/tap-tempo math for the editor's TEMPO transport:
  `clampBpm`/`parseBpmInput` (20–400, shared with the `.sn` parser's range),
  `secondsPerBeat`, `beatsPerBar`/`normalizeBeatsCount`, and
  `bpmFromTapTimestamps` (median interval, so one badly-timed tap doesn't
  dominate). `TAP_RESET_MS` is the 2 s quiet window that ends a tap session.
  No React, AudioContext or `performance.now()` here — the timestamps are
  arguments, so `metronome.test.ts` runs in the node environment. The actual
  Web Audio scheduler is `src/hooks/use-metronome.ts`.
- `key-preview.ts` — pure pitch math for the audible key preview: `midiToFrequency`
  (12-TET, A4 = 440 Hz), and `tonicTriadMidi`/`tonicTriadFrequencies` — a named
  key's major tonic triad voiced from MIDI 60 (C4) plus the key's own semitone
  offset, returning `null` for "Number"/unknown so the caller can no-op.
  `keyToSemitone` in `music.ts` is the one key→pitch table reused here rather than
  a second copy. The Web Audio piano synth is `hooks/use-key-preview.ts`,
  untested by design like the metronome's scheduler.
- `pdf-export.ts` — jsPDF layout built on top of `renderArrangement()`. The
  "chords"/"cl" modes draw bars as colored per-token `doc.text()` calls (amber
  for a chord, gray for a rest, mirroring `ChordTokens` on screen) plus
  filled-rectangle bar separators (`drawSeparator`, mirroring `BarSeparator`)
  instead of a single string containing literal `|`/`||` characters — see
  `buildBarItems`/`drawItems` for the shared layout, and `chord-builder/CLAUDE.md`
  for the on-screen equivalent. `buildSongPdf` also takes a `PreviewFontSize`
  parameter (default `'base'`, byte-identical to the output before this
  parameter existed) that scales the *body* content only — chord/rest font
  size, line height, section gap, and every separator/token spacing constant
  — via the `PDF_SIZING` lookup table, one entry per size, mirroring
  `preview-panel.tsx`'s `FONT_SIZE_CLASSES`; add a new size by extending both
  tables together. The document title/key/time/tempo/style header stays a fixed
  18pt regardless, since the preference is specifically about the same
  content the on-screen preview's text-size setting controls, not the whole
  document. The RGB constants at the top of the file are hand-sampled from
  the light-mode computed style of `.text-primary`/`.text-readout-dim`/
  `.bg-signal` (PDF has no dark mode to source from), not derived from the
  OKLCh tokens automatically — re-sample them if those tokens change. jsPDF's
  built-in fonts use WinAnsiEncoding, which has no glyph for the `♯`/`♭` that
  `renderChord`/`renderNumberChord`/`formatKeyLabel` emit — one out-of-range
  character doesn't just drop, it makes jsPDF emit the *whole* string as raw
  UTF-16BE, which renders as garbage in any PDF viewer, not just the
  accidental. Rather than transliterating those glyphs away (an earlier
  version of this file did, drawing `"F#m"`/`"Ebm7"` in the PDF instead of the
  real symbol), every string that might contain one is drawn through the
  local `drawText()` helper instead of `doc.text()` directly: it splits the
  string into ASCII-only runs (drawn as ordinary text) and accidental
  characters (drawn as stroked vector shapes — `drawSharpGlyph`/
  `drawFlatGlyph` — sized and positioned off the current font size), so ♯/♭
  never reach `doc.text()` at all and the PDF shows the same glyph as the
  screen. Those two functions are shaped after how a *text font* draws the
  symbols (which is what the on-screen preview shows), not after engraved
  staff notation: the sharp is cap-height with straight, vertically staggered
  verticals and slightly heavier slanted crossbars; the flat is taller, with
  an ascender-height stem and a two-segment stroked bowl that returns to the
  foot of the stem, leaving an open hole in the middle. Both are hollow —
  nothing here fills — since a filled bowl read as a solid teardrop. There's
  no visual PDF renderer in this environment, so re-tune them the way they
  were tuned: render to PNG (`pdftoppm`) at several `PreviewFontSize` values
  and compare against the on-screen preview. `tokenWidth()`'s bar-wrap math still measures via the old ASCII
  stand-in (`widthProxyText()`) rather than the vector glyph itself — safe
  only because Courier is monospaced, so a `'#'`/`'b'` occupies the exact
  same cell `drawText` draws the glyph into. Route any new `doc.text()` call
  site through `drawText()` rather than special-casing accidentals there —
  `renderChord`/`renderNumberChord`/`formatKeyLabel` in `music.ts` are correct
  as Unicode and must stay that way for on-screen display and the clipboard
  path; only the PDF path needs the vector substitution.
- `html-export.ts` — `buildSongHtml(...) -> string`, a single self-contained
  HTML file (inline CSS + inline JS, no external requests) built on
  `renderArrangement()`/`renderCleanLyricLine()`/`renderLyricsOnly()` and the
  same four preview modes. Header mirrors the PDF masthead (title, key, time,
  clamped tempo, optional style); body typography scales from `HTML_SIZING`,
  the pixel counterpart of `preview-panel.tsx`'s `FONT_SIZE_CLASSES` (keep
  them in step when adding a size). Every sounding chord token carries a
  `data-chord` JSON attribute (`note`/`accidental`/quality suffix/bass) and
  the inline runtime transposes chord labels when the view-only `#key-select`
  changes — the header's `#key-label` keeps the song's original key — using
  the pitch/spelling tables
  serialized from `music.ts`'s exported `KEY_SEMITONE`/`DEGREE_SEMITONE`/
  `NOTE_NAMES_*`/`FLAT_KEYS` so spelling matches `renderChord` exactly
  (covered across all 12 keys in `html-export.test.ts`). The key selector is
  omitted in Lyrics mode, Number mode, and empty arrangements. `CleanLyricLine`
  carries parallel `wordChordIndices`/`trailingChordIndices` specifically so
  this file can attach each chord's raw metadata without re-deriving word
  placement. Also embeds the preview's `PreviewScrollControls` behavior
  (tap = 60% glide over 2 s, hold = 24 px/s creep, edge disable, hidden when
  not scrollable, `prefers-reduced-motion`) wired to the document scroll, plus
  a Print / Save PDF button and `@media print` styles, plus an always-visible
  `<details>` help block (browser/Open-with alternatives, print shortcuts)
  and a `<noscript>` notice telling a recipient whose viewer blocks scripts
  that the static chart is still readable and which browser to open it in.
  The header's **Tempo** readout carries an icon-only Play/Stop button + beat
  dots (inline play/stop SVGs, both `no-print`) running a self-contained
  metronome that mirrors `use-metronome.ts`'s engine inline (same 25 ms
  scheduler, 120 ms lookahead, 1000 Hz downbeat / 700 Hz other beats, 0.5 peak
  gain, clamped song BPM, beats from `defaultTimeSig[0]`, stop on
  `visibilitychange`/`pagehide`). Unlike the editor transport it has no BPM
  field, tap tempo, volume/mute or persisted settings — it plays the exported
  song's fixed tempo and is hidden in print along with the key selector and
  print button. Next to the Key selector, an icon-only Play button
  (`#key-chord-button`, wrapped with it in `.toolbar-key`, omitted whenever
  the selector is) plays the selected key's major tonic triad from the same
  middle-C voicing/frequencies and piano-like partials as `key-preview.ts` /
  `use-key-preview.ts`; its title follows the selected option and it is
  hidden in print.
  All user text is
  entity-escaped; the runtime reads metadata via `JSON.parse` and writes with
  `textContent`. The hook's `saveHtml` follows `savePdf`'s Tauri-save /
  browser-download fallback.
- `history.ts` — the undo/redo stack transitions (`recordEdit`, `applyUndo`,
  `applyRedo`, `pushSnapshot`) and `HISTORY_LIMIT`. Pure and total: it takes the
  two stacks plus the current `SongSnapshot` and returns new ones, never reading
  the store. `store/editor-store.ts` is the only caller, which is what keeps the
  branching here — where it's testable — instead of inside the store, which the
  `node` test environment can't import cleanly (zustand `persist` has no
  `localStorage` there). `SongSnapshot`'s four fields are deliberately
  `serializeSongFile`'s four arguments; see `store/CLAUDE.md` for why
  `nextSectionId` is excluded and why snapshots may hold references.
- `api.ts` — pure HTTP helpers: `normalizeBaseUrl`, `joinApiUrl`,
  `describeErrorBody`, `apiErrorToMessage`, and the `ApiError` class with its
  `ApiErrorKind` union (`not-configured` | `network` | `timeout` | `http` |
  `malformed`); plus the request/response types and `buildDonationFormData`
  for all five endpoints in `docs/backend-api-endpoints.md`. `describeErrorBody`
  is forgiving in the same spirit as `parseSongFile`: an unhandled backend
  failure arrives as **HTML**, and this must degrade to a generic status line
  rather than throw or leak markup into a toast. `apiErrorToMessage` is the
  single place a thrown value becomes user-facing text — call sites toast its
  output instead of writing their own sentence per failure.
- `api-client.ts` — `apiRequest<T>(path, options)`, the `fetch` transport for
  `simple-notation-api`, plus `API_BASE_URL`/`isApiConfigured()`. Reads
  `import.meta.env.VITE_API_BASE_URL` once at module load. Untested by design
  (see above); `docs/ARCHITECTURE.md`'s Backend API section covers why it's
  `fetch` and not `@tauri-apps/plugin-http`. `body` accepts a `FormData`
  (sent as-is, no JSON encoding, no `Content-Type` override — the donation
  endpoint's screenshot upload needs this) alongside the default JSON case.
- `analytics.ts` — client-side GA4 tracking: `trackExport()` (called from
  `src/hooks/use-export-tracking.ts`) plus `trackTabView()`/
  `trackPreviewModeView()` (called from `src/hooks/use-editor-view-tracking.ts`)
  for `EditorPage`'s Chord/Lyrics structure tab and Preview-mode toggles —
  neither a route change, so neither shows up in GA4 on its own (see this
  file's doc comment). All three share one `sendEvent()` helper (load
  gtag.js, then fire `event`) for the "GA blocked / not configured /
  non-browser ⇒ silent no-op" contract, `GA_MEASUREMENT_ID`, and
  `isGaConfigured()`. `ExportTrackingPayload.exportType` is
  `"pdf" | "copy" | "html" | "share-pdf" | "share-html"` — share actions
  record their own values so usage is measurable separately from export. Like `api-client.ts`, a transport wrapper rather than
  pure logic, and untested by design — script injection and `window.gtag`
  need a real browser. Reads `VITE_GA_MEASUREMENT_ID` once;
  `ensureGtagLoaded()` lazily injects the `gtag.js` `<script>` tag the first
  time any tracking function is called, not at module load, so a build with
  no measurement id configured never touches the DOM at all. `trackExport()`
  replaces the earlier backend-side `/api/export-log` endpoint (see root
  `CLAUDE.md` and `docs/backend-api-endpoints.md`). None of the three are
  called directly from a component, per the root layering rule.
  **Per-page view tracking is deliberately not implemented here** — see this
  file's own doc comment: GA4's Enhanced Measurement already fires a correct
  `page_view` per `react-router-dom` navigation via its own
  `history.pushState` listener, and a manual one was tried and reverted for
  double-counting every route change (`gtm.historyChange-v2` confirmed the
  cause) — `send_page_view: false` only suppresses the *initial* automatic
  hit, not Enhanced Measurement's history-based one.
  **The `gtag` shim must push the `arguments` object, never a spread array**
  (see the inline comment on it): gtag.js distinguishes a *command*
  (`js`/`config`/`event`) from an ordinary data push by testing for an
  Arguments object, so the tidier-looking `(...args) => dataLayer.push(args)`
  silently demotes every command to inert data — `config` never registers, no
  `/g/collect` request is ever sent, and GA reports zero events with no error
  anywhere to point at it. This shipped once and cost a debugging session;
  verify a change here by confirming an actual `en=…` request leaves the
  browser, not just that `dataLayer` grew.
- `legacy-sn-migration.ts` — dev-only: `decodeLegacyXorSongFile(bytes)`, which
  recovers a `.sn` file saved by the pre-migration XOR'd format (tries every
  key a real build could have had baked in, see its own doc comment) so
  `use-song-file-io.ts`'s `migrateLegacySongs` can re-save it in the current
  key-less format. Not part of the regular decode path — `decodeSongFile`
  itself never reads this old format (see root `CLAUDE.md`).
- `recent-files.ts` — `describeRecentFile(path)`, the Recent Songs page's
  display metadata: `{ fileName, location }`. Desktop paths behave as before
  (last segment + the path itself, mirroring `build_menu`'s label logic in
  `src-tauri/src/lib.rs`, which is desktop-only). Android recents hold SAF
  `content://` document URIs, not filesystem paths: their last segment is the
  provider's document id, not a filename (`…/downloads.documents/document/
  msf%3A10866` is the Downloads provider's MediaStore row), which is why
  printing the raw stored path showed provider noise. The function
  percent-decodes the document id, recovers a real filename/folder only from
  the `externalstorage` provider (whose ids are `<volume>:<relative/path>`),
  and otherwise returns `fileName: null` plus a friendly provider label
  ("Downloads", "Google Drive", …) as `location`. The page renders `location`,
  never the raw stored path. `recentFileDisplayName` is the one-string form
  (name, falling back to the location label) for the `migrateLegacySongs`
  failure toast.
- `support-prompt.ts` — pure progression for the recurring "support Simple
  Notation" prompt: `pickSupportPromptTrigger` (a random save index in the
  inclusive 10–20 window), `createSupportPromptProgress`,
  `normalizeSupportPromptProgress` (the forgiving localStorage hardening),
  `recordSupportPromptSave` (counts a successful save and reports whether the
  prompt is due) and `isSupportPromptPending` (the prompt stays pending from
  the trigger onward, so a reload/remount or an ignored close can't silently
  drop it). Dismissing/acting on it (`use-support-prompt.ts`'s
  `dismissPrompt`) persists a fresh cycle — count 0 and a new random trigger —
  so it recurs every 10–20 saves. Stored records carry `version: 3`; older
  v1/v2 records keep their count/trigger but lose their old automatic `shown`
  flag, so an already-earned prompt opens once on the next mount. Persistence
  and the dialog's open state are `hooks/use-support-prompt.ts`;
  `use-song-file-io.ts` calls `recordSave` only after a write actually
  succeeds, so cancelled/failed saves don't count.
  `SUPPORT_PROMPT_STORAGE_KEY` in `constants.ts` is the localStorage key.
- `app-downloads.ts` — the "Get the App" page's (`/download`) download
  targets: `APP_DOWNLOAD_TARGETS` (android/ios/windows/macos/linux, display
  order — no web target: the page is for installing the app, so a web-app
  card would be redundant in every build that can reach it) built once at
  module load from repo-root `.env`
  (`VITE_DOWNLOAD_*_URL` — declared in
  `src/vite-env.d.ts`, documented in `.env.example`; set the same in the
  Vercel project env for the website build). `normalizeDownloadUrl` is the
  pure, tested half: trim, then accept only absolute http(s) — unset/blank/
  invalid collapses to `null`, which puts the platform in the page's grouped
  "Coming soon" panel with no QR. `classifyDownloadLink` (same file) buckets
  a configured URL by exact host (`google-play` / `app-store` / `direct`) so
  the page only uses store wording ("Get on Google Play" / "Download on the
  App Store") for a real store link and generic "Download for <platform>"
  wording for any other link. No CSP `connect-src` entry is needed for these hosts —
  the page opens them via `useOpenExternal()` in the OS browser. Also here
  for the page's "your device" badge: `detectPlatform(ua)` in
  `platform.ts` (Android before Linux, iPhone/iPad classified as iOS), tested
  in `platform.test.ts`; `isMobilePlatform(ua)` reuses that classification for
  device-only UI such as the header Share key.
- `constants.ts` — shared numeric limits and UI timing constants, several of
  which are duplicated on the Rust side (see below) or in a component's class
  string — check both ends before changing a value here. Also holds two
  responsive-layout constants: `EDITOR_SHELL` (the shared column-width class
  string used by `SiteHeader`, `EditorToolbar`, and the editor pane shell) and
  `SPLIT_LAYOUT_QUERY` (the media query `useIsSplitLayout()` matches against) —
  these must stay in sync with each other, since `EDITOR_SHELL`'s `lg:` class
  and `SPLIT_LAYOUT_QUERY`'s `64rem` encode the same breakpoint two different
  ways (Tailwind class vs. JS-evaluated media query) for reasons explained in
  the root `CLAUDE.md`.

## Accidentals display as real ♯/♭ glyphs, never ASCII '#'/'b'

`NOTE_NAMES_SHARP`/`NOTE_NAMES_FLAT` and `KEYS` spell accidentals with plain
ASCII internally (`'C#'`, `'Bb'`) — that's the stored/compared form, safe
because real note letters are always uppercase so a blanket `'#'→♯`, `'b'→♭`
substitution can't collide with a letter (the "B" in "Bb" is untouched).
`degreeToNoteName()` and `formatKeyLabel()` are the two exported functions
that apply that substitution for display — via the private `toAccidentalSymbols()`
helper — so a named-key chord root (e.g. `"E♭m7"`) and the key picker/PDF
header (e.g. `"D♭"`) always show the real glyph. `renderNumberChord()` already
did this for Number-mode accidentals; these two extend the same idea to
letter-key chord roots and key names. The one place that must use the
*pre-substitution* ASCII form is `resolveRootFromNoteName()`'s reverse lookup
(`noteNameRaw()`, not `degreeToNoteName()`), since it matches against
`parseChordInput`'s already ASCII-normalized user-typed text. `pdf-export.ts`'s
`drawText()` draws these same glyphs in the PDF too (as vector strokes, not
font glyphs — jsPDF's built-in fonts can't render them; see that file's
section below), so the PDF output matches the screen rather than falling back
to ASCII.

## `renderArrangement()` is the one place bars become display strings

Three consumers format its `RenderedSection[]` output differently —
`buildPreviewText` (plain clipboard text), `PreviewPanel` (colored per-token
JSX with `BarSeparator` rules — see `chord-builder/CLAUDE.md`), `buildSongPdf`
(colored per-token Courier text plus filled-rectangle separators, wrapped at
bar boundaries by a running width sum instead of one string's
`getTextWidth()`) — plus `buildSongHtml` (per-token spans/rules in standalone
HTML with `data-chord` metadata for its inline key-change runtime) — but none
of them re-derive chord labels,
time-signature-change detection, or lyric/bar linking themselves. If you're about to compute a chord label or "does this bar change
time signature" logic inside a component or `pdf-export.ts`, that logic
probably belongs in `renderArrangement()` (or a helper it calls) instead, so all
three stay in sync automatically.

The companion "Clean L" pipeline is `renderCleanLyricLine()` — it re-derives the
same chord/word-index math independently of `renderArrangement`, because it
needs the raw `LyricLine` (`link` + `chordWordIndices`), which
`RenderedLyricLine` doesn't retain. `getSectionLyricLine()` exists specifically
to look that raw line back up by section id + line index; use it rather than
threading the raw structure through more of the render path.

**The rest sentinel (`'-'`) is display text produced by `renderChord`, but it's
also the value `renderCleanLyricLine` and `linkedChords()` filter on by exact
equality** (`bar.chords.filter((c) => c !== '-')`) to drop rests before laying
out words/chords. This means the "dash vs slash" notation-style preference
(`useNotationStyle`, `src/hooks/use-notation-style.ts`) can't be applied inside
`renderChord`/`renderArrangement` — doing so would break those filters for the
"slash" style, leaking a literal `/` through as an unfiltered rest. Instead,
`withNotationStyle(chords, style)` is applied at each consumer's own join
point, *after* any such filtering: `barText()` (used only by
`buildPreviewText()`'s default "chords" mode and its `cl` mode),
`buildSongPdf()`'s `chords`/`cl` modes, `buildSongHtml()`'s `chords`/`cl`
modes, and `preview-panel.tsx`'s `ChordsView`/
`ChordsAndLyricsView` (via the shared `ChordTokens` helper). `RenderedBar.chords`/
`RenderedLyricLine.chords` themselves always keep the raw `'-'` sentinel — only
the "Chords" and "C & L" views ever display rests as filler, so "Clean L" and
"Lyrics" need no `notationStyle` parameter at all. The two views/modes that also
*color* a rest differently from a chord (`ChordTokens` and `buildSongPdf`'s
`tokensForBar`/`tokensForChords`) need the raw, pre-substitution array
alongside the display array for that — checking the *displayed* value would
only correctly detect a rest for the "dash" style, since "slash" maps it away
from `'-'` before the color check could see it.

## Bar ids and section ids are stable identities — never re-derive them from position

- `Bar.id` and `LyricLine.id` are per-section counters via `nextBarIdFor` /
  `nextLyricLineIdFor` (max existing id + 1) — not array indices. `LyricLine.link`
  stores these bar ids specifically so a lyric-to-bar link survives bar
  reordering; `linkedChords()` and `barsForLink()` both look bars up by id for
  this reason.
- `cloneSection()` remaps bar ids `1..N` in the copy and translates `link`
  entries through that remap (dropping any that don't survive) — mirror this if
  you add another id-referencing field to `LyricLine` or `Section`.
- Whenever you remove a bar (`use-song-actions.ts` calls into here, but the
  invariant is worth knowing at this layer) any `LyricLine.link` referencing it
  must be pruned, and `chordWordIndices` dropped alongside — the chord sequence
  a lyric line indexes into shifts the moment its linked bars change, so a stale
  `chordWordIndices` would silently point a chord at the wrong word.

## New bars inherit time signature, they don't reset to a default

`emptyBar(beats, id, noteValue)` takes both halves of the time signature
tuple — a `noteValue` of `4` is only the fallback for a genuinely new section,
not something callers should assume. `withAppendedEmptyBar(section,
defaultTimeSig)` is the one helper for "add a bar at the end": it copies the
*previous bar's* full `timeSignature` (falling back to the song-level
`defaultTimeSig` only when the section has no bars yet) and picks the next bar
id via `nextBarIdFor`. Both `use-song-actions.ts`'s explicit `addBar` and its
`updateBeat`'s auto-append (a real chord written into a section's final bar
appends a blank trailing bar in the same structure patch — see
`hooks/CLAUDE.md`) go through it, and `addSection` seeds its first bar from
`defaultTimeSig` via `emptySection(id, timeSignature)` rather than hardcoding
`[4, 4]`. If you add another bar-creation call site (e.g. "insert bar at
index"), thread the same fallback chain through instead of defaulting straight
to 4/4 — otherwise changing a section to e.g. 6/8 and adding a bar silently
drops back to a 4-beat bar.

## `UNLINKED_WORD_INDEX` is a sentinel, not a real index

`-1` never appears as a legitimate word index (`lyricWords(text).length` is the
largest valid "trailing" slot), so it's reused to mean "explicitly hide this
chord" in `chordWordIndices`. Any code reading that map needs to treat `-1` as
"suppress," not "clamp to 0" or "ignore/pass through."

## `parseChordInput` reuses `degreeToNoteName` rather than re-deriving note math

`parseChordInput(text, key)` (in `music.ts`) is the reverse of `renderChord` — it
turns freeform typed text (e.g. `"Am7/C"`, or `"1m7/5"` in Number mode) back into
a `Chord`, for the chord picker's quick-entry text box
(`chord-picker-sheet.tsx`). Root and bass letters aren't parsed via a from-scratch
key/semitone computation; instead `resolveRootFromNoteName` **searches**: for
each degree `1..7`, check whether `degreeToNoteName(degree, key, accidental)`
equals the typed text, trying `accidental` in the order *undefined, then `'b'`,
then `'#'`*. This guarantees the parser can only ever produce spellings
`degreeToNoteName` itself would produce, and the natural-first order means a
plain letter (e.g. `"E"`) prefers the degree it's the natural note of over an
enharmonic respelling via an adjacent degree.

This still leaves a genuine ambiguity: for some keys, a flat-tier and a
sharp-tier spelling coincide on the same letter (e.g. in key `Bb`, degree `5`
flatted and degree `4` sharped both render as `"E"`). Typed text alone can't
distinguish these, so the tier order above is also the deterministic tie-break —
don't "fix" one direction without checking `music.test.ts`'s
`parseChordInput` describe block, which documents exactly which combinations are
safe to round-trip and which are expected to resolve to the flat-tier match.

Quality text is matched case-insensitively against `QUALITY_SUFFIX`'s *values*
(the rendered suffix, e.g. `"m7"`), not its keys (the stored preset name, e.g.
`"min7"`) — `QUALITY_SUFFIX_TO_PRESET` is the reverse map used for this. Unmatched
text falls back to custom quality (trimmed, capped at `MAX_QUALITY_LENGTH`), same
permissiveness as `sanitizeChord` in `song-file.ts`.

## Sanitization in `song-file.ts` never throws for a plausible file

`parseSongFile`/`normalizeStructure` clamp or drop individual bad fields (bad
key → `"C"`, bad time sig → `[4,4]`, unknown chord quality → kept as capped
custom text, dangling arrangement/lyric-link ids → dropped) rather than
rejecting the whole file. Only a payload that isn't recognizably a `SongFile` or
bare `MusicStructure` throws. When adding a field to the schema, add the
matching normalization here rather than trusting the shape coming off disk —
`docs/song-file-format.md` has the full list to extend.

`normalizeStructure` is exported (unlike the rest of the parsing internals)
specifically because `store/editor-store.ts`'s zustand `persist` `merge` calls
it directly on rehydration — the persisted localStorage draft bypasses
`parseSongFile` entirely but needs the same defensive coercion (e.g. backfilling
`lyrics: []` and bar ids for a draft persisted before those fields existed).

## The `.sn` codec: plain JS, async, no key

`encodeSongFile`/`decodeSongFile` are **async** — not because of Tauri (there's
no native call left in this file at all), but because the Web Streams
`CompressionStream`/`DecompressionStream` APIs they pipe bytes through are
inherently async. `serializeSongFile`/`parseSongFile` beside them are plain
synchronous JSON work. Don't assume the four functions in this file share a
sync/async shape.

There is no obfuscation key. An earlier version XORed the deflated bytes with a
build-time key baked into the Rust binary; that added no real protection (the
key shipped in every compiled binary, extractable with `strings`) so it was
dropped along with the Rust half of the codec — the container is now just
`"SN1\0"` magic + raw DEFLATE, which is enough to defeat a generic archive tool
and keep the bytes unreadable in a text editor (obfuscation against casual
inspection, never intended as real security). One consequence: `decodeSongFile`
does **not** read `.sn` files saved by the pre-migration XOR'd format — that's a
deliberate breaking change, not a bug, made when nothing depended on reading old
files. `decodeSongFile` still transparently reads the earlier plain-gzip `.sn`
format and legacy plain-text `.json`, unaffected by any of this.

Round-trip, magic-byte, and legacy-format-fallback coverage all live in
`song-file.test.ts` now (previously `cargo test`'s `sn_format_tests`, which no
longer exists since there's no Rust codec left to test).

`MAX_SONG_FILE_BYTES` here must stay equal to `MAX_SN_FILE_BYTES` in
`src-tauri/src/lib.rs` — nothing enforces this automatically. The Rust constant
now only bounds `read_song_file`/`write_song_file`'s raw byte transfer, not any
codec logic.
