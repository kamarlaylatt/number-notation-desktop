# CLAUDE.md — src/lib

Pure domain logic. No React, no Tauri imports (`song-file.ts` is the one
exception — see below). **This is the only directory with automated tests**
(`music.test.ts`, `song-file.test.ts`, `pdf-export.test.ts`, `history.test.ts`,
`api.test.ts`, run by `npm test`); anything here should stay unit-testable in a
plain Node environment.

Two files here are transport wrappers rather than pure logic — `song-file.ts`
(Tauri `invoke`) and `api-client.ts` (`fetch`). The pattern in both cases is the
same: push everything decidable *without* the transport into a pure, tested
neighbour, and leave the wrapper itself untested. Follow it rather than adding
mocking infrastructure — there is none, deliberately.

> **When adding new modules or invariants here, update this file** — it's the
> reference for understanding what each file does and how they coordinate.

## Files and their one job each

- `music.ts` — the data model (`Chord`, `Bar`, `Section`, `MusicStructure`),
  key/degree math, and `renderArrangement()`.
- `song-file.ts` — the on-disk JSON shape (`SongFile`), its
  parser/normalizer/serializer, and thin async wrappers around the Rust `.sn`
  codec.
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
  tables together. The document title/key/time/style header stays a fixed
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
- `recent-files.ts` — `recentFileDisplayName(path)`, a one-function best-effort
  basename extractor for the Recent Songs page, mirroring the same
  last-path-segment logic `build_menu` uses in `src-tauri/src/lib.rs` for the
  native Recents submenu's labels.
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
`getTextWidth()`) — but none of them re-derive chord labels,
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
`buildSongPdf()`'s `chords`/`cl` modes, and `preview-panel.tsx`'s `ChordsView`/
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
not something callers should assume. `use-song-actions.ts`'s `addBar` copies
the *previous bar's* full `timeSignature` (falling back to the song-level
`defaultTimeSig` only when the section has no bars yet), and `addSection`
seeds its first bar from `defaultTimeSig` via `emptySection(id, timeSignature)`
rather than hardcoding `[4, 4]`. If you add another bar-creation call site
(e.g. "insert bar at index"), thread the same fallback chain through instead of
defaulting straight to 4/4 — otherwise changing a section to e.g. 6/8 and
adding a bar silently drops back to a 4-beat bar.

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

## The Rust boundary in `song-file.ts`

`encodeSongFile`/`decodeSongFile` are **async** — they `invoke()` the Rust
`encode_song_bytes`/`decode_song_bytes` commands that do the actual
compress+XOR/decompress+un-XOR — while `serializeSongFile`/`parseSongFile`
beside them are plain synchronous JSON work. Don't assume the four functions in
this file share a sync/async shape. Rust owns the codec so the XOR key never
ships in the frontend bundle; round-trip and legacy-format-fallback coverage for
that logic lives in `cargo test` (`sn_format_tests` in `src-tauri/src/lib.rs`),
not in `song-file.test.ts`.

`MAX_SONG_FILE_BYTES` here must stay equal to `MAX_SN_FILE_BYTES` in
`src-tauri/src/lib.rs` — nothing enforces this automatically.
