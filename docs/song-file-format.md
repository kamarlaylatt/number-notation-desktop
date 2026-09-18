# Song file format

A song is authored as a plain JSON document internally, then wrapped in a
lightweight binary container when saved to disk as a `.sn` file. This doc
covers both layers: the JSON shape (`SongFile` / `MusicStructure`) and the
on-disk `.sn` encoding.

## On-disk container (`.sn`)

`.sn` bytes are produced by `encodeSongFile` and reversed by `decodeSongFile`
(plain TypeScript, [src/lib/song-file.ts](../src/lib/song-file.ts) — no Rust,
no Tauri dependency, so this works identically on desktop, Android, and a
plain website):

```
JSON string --DEFLATE--> compressed --prefix "SN1\0"--> .sn bytes
```

- **Magic header**: 4 bytes, `53 4e 31 00` ("SN1\0") — deliberately not
  gzip's `1f 8b` or zip's `PK`, so generic archive tools don't recognize or
  auto-extract it.
- **Compression**: raw DEFLATE (no gzip/zlib wrapper), via the Web Streams
  `CompressionStream`/`DecompressionStream` APIs (`"deflate-raw"` format).
- **No encryption, no key.** DEFLATE output is already unreadable in a text
  editor, and the custom magic header already defeats generic archive-tool
  auto-detection — the same casual-inspection protection an XOR step would
  add, without the complexity of managing a key. This is deliberately *not*
  a defense against a determined attacker. (An earlier version of this
  format XORed the deflated bytes with a key baked into the compiled Rust
  binary; that key shipped in every binary and added no real protection, so
  it was removed — `.sn` files saved by that earlier build no longer
  decode.)
- **Size limit**: rejected above 1,000,000 bytes (`MAX_SN_FILE_BYTES` /
  `MAX_SONG_FILE_BYTES`, kept in sync between Rust and TypeScript — the Rust
  constant now only bounds `read_song_file`/`write_song_file`'s raw byte
  transfer, since the codec itself moved to TypeScript).

`decodeSongFile` detects format by magic bytes, not file extension, so it
also transparently reads:
- the earlier plain-gzip `.sn` format (`1f 8b` header), and
- legacy plain-text `.json` files (no recognized header — read as raw UTF-8).

This means any of these formats round-trips correctly regardless of the
file's actual name/extension.

## JSON shape (`SongFile`)

Defined in [src/lib/song-file.ts](../src/lib/song-file.ts). This is the
string that gets DEFLATE-compressed above.

```ts
interface SongFile {
  format: "number-notation-song"
  version: 1
  title: string
  tempo: number
  style: string
  structure: MusicStructure
}
```

- `format` / `version`: fixed literals identifying this as a Number Notation
  song file (version `1` is the *wrapper* version — see `structure.version`
  below for the music-structure schema version, which is separate).
- `title`: song title, capped at 200 chars (`MAX_TITLE_LENGTH`).
- `tempo`: BPM, integer clamped to 20–400 (`TEMPO_MIN`/`TEMPO_MAX`), default 120.
- `style`: free-text genre tag (e.g. "Pop", "Rock", "Country"), capped at 60
  chars (`MAX_STYLE_LENGTH`).
- `structure`: the actual musical content — see below.

A bare `MusicStructure` (no wrapper) is also accepted when opening a file,
for backward compatibility with older exports — it's treated as
`title: "", tempo: 120, style: ""`.

### `MusicStructure`

Defined in [src/lib/music.ts](../src/lib/music.ts):

```ts
interface MusicStructure {
  version: number          // schema version, currently 0.2
  data: {
    key: string             // 'Number' | 'C' | 'Db' | 'D' | ... (KEY_OPTIONS)
    defaultTimeSig: [number, number]
    arrangement: number[]    // section ids, in play order (can repeat)
    sections: Section[]
  }
}
```

- `key`: `'Number'` displays chords as scale degrees (`1`, `6m`, `♭7`...)
  instead of resolved note names; otherwise one of the 12 conventional key
  names (`KEYS`).
- `defaultTimeSig`: fallback time signature shown when a bar doesn't
  introduce a change.
- `arrangement`: the *play order* — a list of section ids (sections can
  repeat, e.g. `[Verse, Chorus, Verse, Chorus, Bridge, Chorus]`). This is
  distinct from `sections`, which holds each section's definition exactly
  once.

### `Section`

```ts
interface Section {
  id: number
  name: string        // capped at MAX_TITLE_LENGTH
  bars: Bar[]
  lyrics: LyricLine[]
}
```

### `Bar`

```ts
interface Bar {
  id: number                    // stable identity, survives reordering
  timeSignature: [number, number]
  notes: NoteWrap[]             // one per beat
}

interface NoteWrap {
  chord: Chord
}
```

A bar's `id` is its stable identity — used by `LyricLine.link` (below) to
reference specific bars independent of their array position, so a lyric
link survives bar reordering. Bars from files predating the lyrics feature
(no valid/unique ids) are re-indexed `1..N` in array order on load — safe
because such files have no lyric links to preserve.

### `Chord`

```ts
type Degree = '-' | '1' | '2' | '3' | '4' | '5' | '6' | '7'
type Accidental = '#' | 'b'
type Quality =
  | 'maj' | 'min' | 'dim' | 'aug'
  | 'dom7' | 'maj7' | 'min7'
  | 'sus2' | 'sus4' | 'add9'

interface Chord {
  note: Degree                  // '-' = rest
  accidental?: Accidental
  quality?: string               // a Quality preset, or arbitrary custom text
  baseDegree?: Degree             // slash-chord bass note, e.g. "1/3"
  baseAccidental?: Accidental
}
```

- `note: '-'` represents a rest (empty beat); all other chord fields are
  ignored/dropped for a rest.
- `quality` accepts one of the 10 presets above (rendered via a fixed
  suffix table) *or* arbitrary custom text (e.g. `"add9#11"`), trimmed and
  capped at 16 chars (`MAX_QUALITY_LENGTH`), for extensions the presets
  don't cover.
- `baseDegree`/`baseAccidental` encode a slash chord's bass note (e.g. `1/3`,
  rendered as `C/E` in a resolved key). Absent or `'-'` means no slash.

### `LyricLine`

```ts
interface LyricLine {
  id: number
  text: string                          // capped at MAX_LYRIC_LINE_LENGTH (500)
  link?: number[]                       // bar ids this line covers
  chordWordIndices?: Record<number, number>
}
```

- `link`: the **bar ids** (not array indices) this lyric line is aligned to,
  so the link survives bar reordering. Doesn't need to be contiguous — a
  line can skip an instrumental bar in between. Render order follows the
  bars' actual position in `section.bars`, not the order ids appear in this
  array.
- `chordWordIndices`: only meaningful for the "Clean L" preview mode. Maps a
  chord's position in the linked bars' chord sequence (0-based, rests
  excluded, song order) to the word index (into the line's whitespace-split
  words) it should render above. A chord with no entry defaults to sitting
  above the word at its own sequence position. A word index equal to the
  word count is the "trailing" slot, for chords past the end of the line.
  The sentinel value `-1` (`UNLINKED_WORD_INDEX`) explicitly hides a chord
  that would otherwise show by default. Reset whenever `link` changes, since
  the chord sequence it indexes into shifts.

## Parsing & sanitization

`parseSongFile` (in `song-file.ts`) never rejects a structurally-plausible
file outright — scalar fields are clamped/coerced to safe values instead of
throwing:

- Unknown `key` → falls back to `'C'`.
- Invalid `defaultTimeSig` → falls back to `[4, 4]`.
- `arrangement` entries with no matching section id are dropped.
- `Chord.note` outside `DEGREES` → forced to `'-'` (rest).
- `Chord.accidental`/`baseAccidental` outside `'#' | 'b'` → dropped.
- `Chord.quality` outside the presets → kept as trimmed, length-capped custom
  text (or dropped if empty).
- `LyricLine.link` entries not matching a real bar id in the section → 
  filtered out; the whole `link` is dropped if nothing survives.
- `LyricLine.chordWordIndices` entries with a non-integer key or invalid
  value → dropped; the whole map is dropped if nothing survives.
- `tempo` → clamped to 20–400, defaulting to 120 if missing/non-numeric.
- `title`/`style`/section `name` → truncated to their max lengths.
- Files over `MAX_SONG_FILE_BYTES` (1 MB of JSON text) are rejected outright.

Only a genuinely unrecognizable payload (not a wrapped `SongFile`, not a bare
`MusicStructure`) throws `"Unrecognized song file format."`.

## Schema version history

- `structure.version` tracks the *music-structure* schema (currently `0.2`),
  separate from the `SongFile.version` wrapper (`1`).
- v0.2 added `Section.lyrics` (bar-linked lyric lines) and stable `Bar.id`s.
  Older files without these are migrated on load: `lyrics` defaults to `[]`,
  and bars get synthetic sequential ids as described above.
