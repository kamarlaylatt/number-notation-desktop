import { MAX_QUALITY_LENGTH } from '@/lib/constants'

export type Degree = '-' | '1' | '2' | '3' | '4' | '5' | '6' | '7'
export type Accidental = '#' | 'b'
export type Quality =
  | 'maj' | 'min' | 'dim' | 'aug'
  | 'dom7' | 'maj7' | 'min7'
  | 'sus2' | 'sus4' | 'add9'

export interface Chord {
  note: Degree
  accidental?: Accidental
  /** A preset from QUALITIES, or arbitrary custom text (e.g. "add9#11") for
   *  extensions the presets don't cover. */
  quality?: string
  /** Bass note for a slash chord (e.g. "1/3"); undefined or '-' means no slash. */
  baseDegree?: Degree
  baseAccidental?: Accidental
}

export interface NoteWrap {
  chord: Chord
}

export interface Bar {
  id: number
  timeSignature: [number, number]
  notes: NoteWrap[]
}

/** Sentinel `chordWordIndices` value meaning "hide this chord" — falls
 *  outside every valid word/trailing-slot index, so renderCleanLyricLine's
 *  range checks drop it regardless of what its default position would be. */
export const UNLINKED_WORD_INDEX = -1

export interface LyricLine {
  id: number
  text: string
  /** Bar ids this line covers, by identity (not array position), so a link
   *  survives reordering. Not required to be contiguous — a line can skip
   *  a bar in between (e.g. an instrumental bar with no words). Render
   *  order follows the bars' actual position in section.bars, not the
   *  order ids were added to this array. */
  link?: number[]
  /** For "Clean L" mode: maps a chord's position in the linked-bars' chord
   *  sequence (0-based, rests excluded, song order) to the word index (into
   *  lyricWords(text)) it should sit above. A chord with no entry here
   *  defaults to sitting above the word at its own sequence position (chord
   *  0 → word 0, chord 1 → word 1, ...). Several chords may target the same
   *  word — they render in sequence order (e.g. "C Em" above one word). A
   *  word index equal to lyricWords(text).length is the free slot after the
   *  last word, for chords that fall past the end of the line.
   *  UNLINKED_WORD_INDEX explicitly hides the chord (used to "unlink" it
   *  from the UI, overriding whatever its default position would show).
   *  Reset whenever `link` changes, since the chord sequence it indexes
   *  into shifts. */
  chordWordIndices?: Record<number, number>
}

export interface Section {
  id: number
  name: string
  bars: Bar[]
  lyrics: LyricLine[]
}

export interface MusicStructure {
  version: number
  data: {
    key: string
    defaultTimeSig: [number, number]
    arrangement: number[]
    sections: Section[]
  }
}

export const TIME_SIGNATURES: [number, number][] = [
  [2, 4], [3, 4], [4, 4], [5, 4], [6, 4],
  [6, 8], [7, 8], [9, 8], [12, 8],
]

// Conventional key names: flat keys use b, sharp keys use #
export const KEYS = [
  'C', 'Db', 'D', 'Eb', 'E', 'F',
  'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
] as const
export type Key = typeof KEYS[number]

// 'Number' displays chords as scale degrees (1, 6m, ♭7, 57…) instead of note names
export const KEY_OPTIONS = ['Number', ...KEYS] as const

// Semitone offset of each scale degree above the key's root. Exported so
// `html-export.ts` can serialize the same table into the standalone file's
// inline key-change runtime rather than keeping a second copy.
export const DEGREE_SEMITONE: Record<Exclude<Degree, '-'>, number> = {
  '1': 0, '2': 2, '3': 4, '4': 5, '5': 7, '6': 9, '7': 11,
}

// Note names to use when deriving chords in a given key
export const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const NOTE_NAMES_FLAT  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

// F, Bb, Eb, Ab, Db, Gb use flat names for derived notes
export const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb'])

// Map any key name (including legacy sharp names) to semitone 0–11
export const KEY_SEMITONE: Record<string, number> = {
  'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3,
  'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8,
  'A': 9, 'A#': 10, 'Bb': 10, 'B': 11, 'Cb': 11,
}

/** Semitone offset of a key's tonic (C = 0), or `undefined` for "Number"/
 *  unknown names. Exported so `lib/key-preview.ts` can build the audible
 *  tonic triad from the one key→pitch table rather than redeclaring it. */
export function keyToSemitone(key: string): number | undefined {
  return KEY_SEMITONE[key]
}

export const DEGREES: Degree[] = ['-', '1', '2', '3', '4', '5', '6', '7']

export const QUALITIES: Quality[] = [
  'maj', 'min', 'dim', 'aug',
  'dom7', 'maj7', 'min7',
  'sus2', 'sus4', 'add9',
]

const QUALITY_SUFFIX: Record<Quality, string> = {
  maj: '', min: 'm', dim: 'dim', aug: 'aug',
  dom7: '7', maj7: 'maj7', min7: 'm7',
  sus2: 'sus2', sus4: 'sus4', add9: 'add9',
}

export const QUALITY_LABEL: Record<Quality, string> = {
  maj: 'maj', min: 'min', dim: 'dim', aug: 'aug',
  dom7: '7', maj7: 'maj7', min7: 'm7',
  sus2: 'sus2', sus4: 'sus4', add9: 'add9',
}

/** The curated one-tap set behind the chord picker's Common tab, grouped by
 *  the role each chord plays in modern songs. Triads lead in pop-progression
 *  order (I, V, vi, iii, IV, ii); the Sevenths and Borrowed groups are ordered
 *  by root note, C→B, natural before its flat on the same letter (e.g. E then
 *  E♭). Degrees are relative to the song's key like every other
 *  `Chord`, so one entry covers all twelve keys. "Borrowed" holds the chords
 *  from the parallel minor (1m, 4m, ♭3, ♭6, ♭7) plus the major II/III/VI
 *  secondary dominants (2, 3, 6) — the colours common in pop but outside the
 *  key's own diatonic set. Change the Common tab by editing this list, not
 *  the sheet. */
export const ESSENTIAL_CHORDS: { label: string; chords: Chord[] }[] = [
  {
    label: 'Triads',
    chords: [
      { note: '1', quality: 'maj' },
      { note: '5', quality: 'maj' },
      { note: '6', quality: 'min' },
      { note: '3', quality: 'min' },
      { note: '4', quality: 'maj' },
      { note: '2', quality: 'min' },
    ],
  },
  {
    label: 'Sevenths',
    chords: [
      { note: '1', quality: 'dom7' },
      { note: '1', quality: 'maj7' },
      { note: '4', quality: 'dom7' },
      { note: '5', quality: 'dom7' },
    ],
  },
  {
    label: 'Borrowed',
    chords: [
      { note: '1', quality: 'min' },
      { note: '2', quality: 'maj' },
      { note: '3', quality: 'maj' },
      { note: '3', accidental: 'b', quality: 'maj' },
      { note: '4', quality: 'min' },
      { note: '6', quality: 'maj' },
      { note: '6', accidental: 'b', quality: 'maj' },
      { note: '7', accidental: 'b', quality: 'maj' },
    ],
  },
]

export function isPresetQuality(quality: string): quality is Quality {
  return (QUALITIES as string[]).includes(quality)
}

// Presets render via QUALITY_SUFFIX; anything else is custom text rendered verbatim.
export function qualitySuffix(quality?: string): string {
  if (!quality) return ''
  return isPresetQuality(quality) ? QUALITY_SUFFIX[quality] : quality
}

// NOTE_NAMES_SHARP/FLAT spell accidentals with ASCII '#'/'b' — real note
// letters are always uppercase, so a blanket substitution can't collide with
// the letter itself (e.g. the "B" in "Bb"). This turns that internal ASCII
// spelling into the real ♯/♭ glyphs sheet music actually uses; only
// `resolveRootFromNoteName`'s reverse lookup needs the pre-substitution form,
// since it matches against user-typed text that's already ASCII-normalized.
function toAccidentalSymbols(noteName: string): string {
  return noteName.replace(/#/g, '♯').replace(/b/g, '♭')
}

function noteNameRaw(
  degree: Exclude<Degree, '-'>,
  key: string,
  accidental?: Accidental,
): string {
  const keyIndex = KEY_SEMITONE[key]
  if (keyIndex === undefined) return '?'
  let noteIndex = (keyIndex + DEGREE_SEMITONE[degree]) % 12
  if (accidental === '#') noteIndex = (noteIndex + 1) % 12
  if (accidental === 'b') noteIndex = (noteIndex + 11) % 12
  // b accidental → flat names; # accidental → sharp names; else follow the key
  const useFlat = accidental === 'b' ? true : accidental === '#' ? false : FLAT_KEYS.has(key)
  return useFlat ? NOTE_NAMES_FLAT[noteIndex] : NOTE_NAMES_SHARP[noteIndex]
}

/** Display form of a scale degree's note name in a given key — e.g. "E♭",
 *  "D♯" — using real accidental glyphs rather than ASCII 'b'/'#'. */
export function degreeToNoteName(
  degree: Exclude<Degree, '-'>,
  key: string,
  accidental?: Accidental,
): string {
  const raw = noteNameRaw(degree, key, accidental)
  return raw === '?' ? raw : toAccidentalSymbols(raw)
}

/** Display form of a key name — e.g. "D♭" — for key pickers and PDF headers.
 *  `KEY_OPTIONS`/song data keep storing the plain ASCII spelling. */
export function formatKeyLabel(key: string): string {
  return key === 'Number' ? key : toAccidentalSymbols(key)
}

function renderNumberChord(chord: Chord): string {
  const acc = chord.accidental === '#' ? '♯' : chord.accidental === 'b' ? '♭' : ''
  const suffix = qualitySuffix(chord.quality)
  const base = chord.baseDegree && chord.baseDegree !== '-' ? '/' + renderNumberBase(chord) : ''
  return acc + chord.note + suffix + base
}

function renderNumberBase(chord: Chord): string {
  const baseAcc = chord.baseAccidental === '#' ? '♯' : chord.baseAccidental === 'b' ? '♭' : ''
  return baseAcc + chord.baseDegree
}

export function renderChord(chord: Chord, key: string): string {
  if (chord.note === '-') return '-'
  if (key === 'Number') return renderNumberChord(chord)
  const root = degreeToNoteName(chord.note, key, chord.accidental)
  const suffix = qualitySuffix(chord.quality)
  const base =
    chord.baseDegree && chord.baseDegree !== '-'
      ? '/' + degreeToNoteName(chord.baseDegree, key, chord.baseAccidental)
      : ''
  return root + suffix + base
}

// Reverse of QUALITY_SUFFIX, case-insensitive keys, built once — lets typed
// suffix text (e.g. "M7") resolve back to its canonical preset ("min7"), which
// then always re-renders via the canonical QUALITY_SUFFIX casing ("m7").
const QUALITY_SUFFIX_TO_PRESET: Record<string, Quality> = Object.fromEntries(
  (Object.entries(QUALITY_SUFFIX) as [Quality, string][])
    .filter(([, suffix]) => suffix !== '')
    .map(([quality, suffix]) => [suffix.toLowerCase(), quality]),
)

/** Resolve typed note-name text (e.g. "E", "F#", "Bb") to a scale degree +
 *  accidental in the given key, by searching rather than computing music
 *  theory directly: try every degree's natural spelling first, then every
 *  degree's flat spelling, then sharp. This guarantees results agree exactly
 *  with `degreeToNoteName`'s own spelling choices, and the natural-first order
 *  means a plain spelling (e.g. "E") always resolves to the degree whose
 *  natural note it is, never an enharmonic respelling via an adjacent degree
 *  (e.g. never "F" natural as "E#"). */
function resolveRootFromNoteName(
  noteText: string,
  key: string,
): { degree: Exclude<Degree, '-'>; accidental?: Accidental } | null {
  const degrees: Exclude<Degree, '-'>[] = ['1', '2', '3', '4', '5', '6', '7']
  for (const accidental of [undefined, 'b', '#'] as const) {
    for (const degree of degrees) {
      if (noteNameRaw(degree, key, accidental) === noteText) {
        return accidental ? { degree, accidental } : { degree }
      }
    }
  }
  return null
}

/** Parse freeform chord text (e.g. "Am7/C" in a letter key, or "1m7/5" in
 *  Number mode) into a Chord, or null if it isn't a resolvable chord. Used by
 *  the chord picker's quick-entry text box. Accepts either ASCII (#/b) or the
 *  unicode accidental symbols (♯/♭) that renderChord itself produces. Quality
 *  text is matched case-insensitively against known preset suffixes first,
 *  falling back to arbitrary custom text (capped at MAX_QUALITY_LENGTH) —
 *  same permissiveness as the existing custom-quality input. */
export function parseChordInput(text: string, key: string): Chord | null {
  const normalized = text.trim().replace(/♯/g, '#').replace(/♭/g, 'b')
  if (normalized === '' || normalized === '-') return { note: '-' }

  const slashIndex = normalized.indexOf('/')
  const rootPart = slashIndex === -1 ? normalized : normalized.slice(0, slashIndex)
  const basePart = slashIndex === -1 ? null : normalized.slice(slashIndex + 1)
  if (basePart === '') return null // dangling "/"

  const rootMatch =
    key === 'Number'
      ? rootPart.match(/^(b|#)?([1-7])/)
      : rootPart.match(/^([A-Ga-g])(b|#)?/)
  if (!rootMatch) return null

  let note: Exclude<Degree, '-'>
  let accidental: Accidental | undefined
  let qualityRaw: string
  if (key === 'Number') {
    accidental = rootMatch[1] as Accidental | undefined
    note = rootMatch[2] as Exclude<Degree, '-'>
    qualityRaw = rootPart.slice(rootMatch[0].length)
  } else {
    const letterText = rootMatch[1].toUpperCase() + (rootMatch[2] ?? '')
    const resolved = resolveRootFromNoteName(letterText, key)
    if (!resolved) return null
    note = resolved.degree
    accidental = resolved.accidental
    qualityRaw = rootPart.slice(rootMatch[0].length)
  }

  let baseDegree: Degree | undefined
  let baseAccidental: Accidental | undefined
  if (basePart !== null) {
    if (key === 'Number') {
      const m = basePart.match(/^(b|#)?([1-7])$/)
      if (!m) return null
      baseAccidental = m[1] as Accidental | undefined
      baseDegree = m[2] as Degree
    } else {
      const m = basePart.match(/^([A-Ga-g])(b|#)?$/)
      if (!m) return null
      const resolved = resolveRootFromNoteName(m[1].toUpperCase() + (m[2] ?? ''), key)
      if (!resolved) return null
      baseDegree = resolved.degree
      baseAccidental = resolved.accidental
    }
  }

  const trimmedQuality = qualityRaw.trim()
  let quality: string | undefined
  if (trimmedQuality) {
    const preset = QUALITY_SUFFIX_TO_PRESET[trimmedQuality.toLowerCase()]
    quality = preset ?? trimmedQuality.slice(0, MAX_QUALITY_LENGTH)
  }

  return { note, accidental, quality, baseDegree, baseAccidental }
}

export function sameTimeSig(a: [number, number], b: [number, number]): boolean {
  return a[0] === b[0] && a[1] === b[1]
}

export interface RenderedBar {
  /** "(3/4)" when the time signature changes from the previous bar, else null */
  tsLabel: string | null
  chords: string[]
  barId: number
}

export interface RenderedLyricLine {
  text: string
  /** One entry per linked bar (each bar's own chords), in section order;
   *  empty if unlinked. Kept bar-grouped so renderers can draw "|" between bars. */
  chords: string[][]
  linked: boolean
}

export interface RenderedSection {
  sectionId: number
  name: string
  bars: RenderedBar[]
  lyricLines: RenderedLyricLine[]
}

/** The four ways a song can be rendered for preview, PDF export and clipboard
 *  copy — kept together so every consumer offers/handles the same set. */
export type PreviewMode = 'chords' | 'cl' | 'clean' | 'lyrics'

export const PREVIEW_MODES: { value: PreviewMode; label: string }[] = [
  { value: 'chords', label: 'Chords' },
  { value: 'cl', label: 'C & L' },
  { value: 'clean', label: 'Clean L' },
  { value: 'lyrics', label: 'Lyrics' },
]

/**
 * Render the arrangement into display-ready strings. Single source of truth
 * for the preview panel, clipboard text and PDF export; arrangement entries
 * without a matching section are skipped.
 */
export function renderArrangement(structure: MusicStructure): RenderedSection[] {
  const { key, arrangement, sections } = structure.data
  const defaultTimeSig: [number, number] = structure.data.defaultTimeSig ?? [4, 4]
  const sectionById = new Map(sections.map((s) => [s.id, s]))

  const rendered: RenderedSection[] = []
  for (const sectionId of arrangement) {
    const section = sectionById.get(sectionId)
    if (!section) continue

    let prevTs: [number, number] = defaultTimeSig
    const bars: RenderedBar[] = section.bars.map((bar) => {
      const ts = bar.timeSignature
      const tsLabel = sameTimeSig(prevTs, ts) ? null : `(${ts[0]}/${ts[1]})`
      prevTs = ts
      return { tsLabel, chords: bar.notes.map((n) => renderChord(n.chord, key)), barId: bar.id }
    })
    const lyricLines: RenderedLyricLine[] = (section.lyrics ?? []).map((line) => {
      const linkedBars = barsForLink(line.link, bars)
      return {
        text: line.text,
        chords: linkedBars.map((b) => b.chords),
        linked: linkedBars.length > 0,
      }
    })
    rendered.push({ sectionId: section.id, name: section.name, bars, lyricLines })
  }
  return rendered
}

/** Resolve a lyric line's bar-id links to their RenderedBars, in the bars'
 *  actual section order (not link-array order) — `bars` is already in that
 *  order since it's built from a single `section.bars.map(...)` pass. */
function barsForLink(link: number[] | undefined, bars: RenderedBar[]): RenderedBar[] {
  if (!link || link.length === 0) return []
  const linkSet = new Set(link)
  return bars.filter((b) => linkSet.has(b.barId))
}

/** How a held/repeated beat (a rest, internally always `'-'`) is displayed.
 *  Applied only at join time (see `withNotationStyle`), never inside
 *  `renderChord`/`renderArrangement` — several other pure functions
 *  (`renderCleanLyricLine`, `linkedChords`) filter rendered chord strings by
 *  exact equality to `'-'`, so that sentinel must survive unchanged through
 *  `RenderedBar.chords`/`RenderedLyricLine.chords`. */
export type NotationStyle = 'dash' | 'slash'

/** How large the Chords/C & L/Clean L/Lyrics preview text renders — a
 *  presentation-only concern (unlike `NotationStyle`, it plays no part in any
 *  rendering *logic* here), but declared alongside it rather than in
 *  `use-preview-font-size.ts` because `pdf-export.ts` needs it too, and `lib`
 *  may not import from `hooks` (root `CLAUDE.md`'s layering rule) — the type
 *  has to live somewhere both `lib` and `hooks` can reach. */
export type PreviewFontSize = 'base' | 'lg' | 'xl' | '2xl'

const REST_SYMBOL_BY_STYLE: Record<NotationStyle, string> = { dash: '-', slash: '/' }

/** Swaps the rest sentinel for its display symbol; a no-op for 'dash', the
 *  sentinel's own value. Call this on a bar's chord array right before
 *  joining it into display text — not any earlier in the pipeline. */
export function withNotationStyle(chords: string[], style: NotationStyle): string[] {
  if (style === 'dash') return chords
  const sym = REST_SYMBOL_BY_STYLE[style]
  return chords.map((c) => (c === '-' ? sym : c))
}

export function barText(bar: RenderedBar, notationStyle: NotationStyle = 'dash'): string {
  return `${bar.tsLabel ? `${bar.tsLabel} ` : ''}${withNotationStyle(bar.chords, notationStyle).join(' ')}`
}

/** renderArrangement doesn't carry the raw LyricLine (link/chordWordIndices)
 *  through to RenderedLyricLine, so look it up by section id + line index
 *  for "Clean L", the only mode that needs it. */
export function getSectionLyricLine(
  structure: MusicStructure,
  sectionId: number,
  lineIndex: number,
): LyricLine | undefined {
  const section = structure.data.sections.find((s) => s.id === sectionId)
  return section?.lyrics[lineIndex]
}

function cleanLyricLineText(structure: MusicStructure, section: RenderedSection, lineIndex: number): string | null {
  const source = getSectionLyricLine(structure, section.sectionId, lineIndex)
  if (!source) return null
  const clean = renderCleanLyricLine(source, section.bars)
  const cells = [
    ...clean.words.map((w) => ({ top: w.chordsAbove.join(' '), bottom: w.word })),
    ...(clean.trailingChords.length ? [{ top: clean.trailingChords.join(' '), bottom: '' }] : []),
  ]
  const widths = cells.map((c) => Math.max(c.top.length, c.bottom.length))
  const chordLine = cells.map((c, i) => c.top.padEnd(widths[i])).join(' ')
  const wordLine = cells.map((c, i) => c.bottom.padEnd(widths[i])).join(' ')
  return `${chordLine}\n${wordLine}`
}

export function buildPreviewText(
  structure: MusicStructure,
  mode: PreviewMode = 'chords',
  notationStyle: NotationStyle = 'dash',
): string {
  const sections = renderArrangement(structure)

  if (mode === 'cl') {
    return sections
      .map(({ name, lyricLines }) => {
        const body = lyricLines.length
          ? lyricLines
              .map((line) => {
                if (!line.linked) return line.text
                const chordLine =
                  line.chords.map((bar) => withNotationStyle(bar, notationStyle).join(' ')).join(' | ') + ' |'
                return `${chordLine}\n${line.text}`
              })
              .join('\n\n')
          : '(no lines yet)'
        return `${name}\n${body}`
      })
      .join('\n\n')
  }

  if (mode === 'clean') {
    return sections
      .map((section) => {
        const lines = section.lyricLines
          .map((_line, i) => cleanLyricLineText(structure, section, i))
          .filter((line): line is string => line !== null)
        return `${section.name}\n${lines.length ? lines.join('\n\n') : '(no lines yet)'}`
      })
      .join('\n\n')
  }

  if (mode === 'lyrics') {
    return sections
      .map(({ name, lyricLines }) => {
        const body = lyricLines.length ? lyricLines.map((l) => l.text).join('\n') : '(no lines yet)'
        return `${name}\n${body}`
      })
      .join('\n\n')
  }

  return sections
    .map(({ name, bars }) => `${name}\n|| ${bars.map((b) => barText(b, notationStyle)).join(' | ')} ||`)
    .join('\n\n')
}

export function lyricWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean)
}

export interface CleanLyricWord {
  word: string
  chordsAbove: string[]
}

export interface CleanLyricLine {
  words: CleanLyricWord[]
  /** Chords assigned to the free slot after the last word (wordIndex ===
   *  words.length) — for chords that fall past the end of the line. */
  trailingChords: string[]
  /** Parallel to each word's `chordsAbove`: index into the raw chord sequence
   *  (linked bars in section order, rests excluded). `html-export.ts` uses
   *  these to attach each displayed chord's original `Chord` metadata for the
   *  standalone file's interactive key change without re-deriving placement. */
  wordChordIndices: number[][]
  /** Parallel to `trailingChords` — same raw sequence indices. */
  trailingChordIndices: number[]
}

/**
 * "Clean L" rendering: every chord change across the linked bars (in section
 * order, beat order, skipping rests) gets its own word — not just one chord
 * per bar, so a bar with multiple chord changes (e.g. "G - Em -") surfaces
 * both. Each chord's word is `line.chordWordIndices[chordIndex]` if set,
 * else its own sequence position (chord 0 → word 0, chord 1 → word 1, ...).
 * Several chords can target the same word and render in sequence order;
 * chords targeting `words.length` land in `trailingChords` instead. Chords
 * targeting an index further past the end are simply not annotated.
 */
export function renderCleanLyricLine(line: LyricLine, bars: RenderedBar[]): CleanLyricLine {
  const words = lyricWords(line.text)
  const linkedBars = barsForLink(line.link, bars)
  const chords = linkedBars.flatMap((bar) => bar.chords.filter((c) => c !== '-'))
  const chordsByWordIndex = new Map<number, { chord: string; index: number }[]>()
  const trailing: { chord: string; index: number }[] = []
  chords.forEach((chord, i) => {
    const wordIndex = line.chordWordIndices?.[i] ?? i
    if (wordIndex >= 0 && wordIndex < words.length) {
      const list = chordsByWordIndex.get(wordIndex)
      if (list) list.push({ chord, index: i })
      else chordsByWordIndex.set(wordIndex, [{ chord, index: i }])
    } else if (wordIndex === words.length) {
      trailing.push({ chord, index: i })
    }
  })
  return {
    words: words.map((word, i) => ({
      word,
      chordsAbove: (chordsByWordIndex.get(i) ?? []).map((c) => c.chord),
    })),
    trailingChords: trailing.map((c) => c.chord),
    wordChordIndices: words.map((_word, i) => (chordsByWordIndex.get(i) ?? []).map((c) => c.index)),
    trailingChordIndices: trailing.map((c) => c.index),
  }
}

/** Chord symbols (rests excluded) across a link's bars, in the bars' actual
 *  song order — the exact sequence `chordWordIndices` indexes into. Used by
 *  the bar-link picker UI to show/assign per-chord word placement. */
export function linkedChords(sectionBars: Bar[], link: number[] | undefined, key: string): string[] {
  if (!link || link.length === 0) return []
  const linkSet = new Set(link)
  return sectionBars
    .filter((b) => linkSet.has(b.id))
    .flatMap((b) => b.notes.map((n) => renderChord(n.chord, key)))
    .filter((c) => c !== '-')
}

export function renderLyricsOnly(
  structure: MusicStructure,
): { sectionName: string; lines: string[] }[] {
  return renderArrangement(structure).map((section) => ({
    sectionName: section.name,
    lines: section.lyricLines.map((l) => l.text),
  }))
}

export function emptyBar(beats = 4, id = 1, noteValue = 4): Bar {
  return {
    id,
    timeSignature: [beats, noteValue],
    notes: Array.from({ length: beats }, () => ({ chord: { note: '-' as Degree } })),
  }
}

export function emptySection(id: number, timeSignature: [number, number] = [4, 4]): Section {
  return { id, name: 'New Section', bars: [emptyBar(timeSignature[0], 1, timeSignature[1])], lyrics: [] }
}

export function emptyLyricLine(id: number): LyricLine {
  return { id, text: '' }
}

export function nextBarIdFor(section: Section): number {
  const ids = section.bars.map((b) => b.id)
  return ids.length ? Math.max(...ids) + 1 : 1
}

/**
 * Return a copy of `section` with a blank bar appended, inheriting the last
 * bar's full time signature (falling back to `defaultTimeSig` only when the
 * section has no bars at all). Shared by the explicit "+ Bar" action and the
 * editor's auto-append after a chord is written into a section's final bar, so
 * both create identical bars — don't inline another `emptyBar(...)` call site.
 */
export function withAppendedEmptyBar(
  section: Section,
  defaultTimeSig: [number, number] = [4, 4]
): Section {
  const [beats, noteValue] = section.bars.at(-1)?.timeSignature ?? defaultTimeSig
  return { ...section, bars: [...section.bars, emptyBar(beats, nextBarIdFor(section), noteValue)] }
}

export function nextLyricLineIdFor(section: Section): number {
  const ids = section.lyrics.map((l) => l.id)
  return ids.length ? Math.max(...ids) + 1 : 1
}

export function cloneSection(section: Section, id: number): Section {
  const barIdMap = new Map<number, number>()
  const bars = section.bars.map((bar, i) => {
    const newId = i + 1
    barIdMap.set(bar.id, newId)
    return {
      id: newId,
      timeSignature: bar.timeSignature,
      notes: bar.notes.map((noteWrap) => ({ chord: { ...noteWrap.chord } })),
    }
  })
  const lyrics = section.lyrics.map((line, i) => {
    const link = line.link
      ?.map((barId) => barIdMap.get(barId))
      .filter((barId): barId is number => barId !== undefined)
    return {
      id: i + 1,
      text: line.text,
      ...(link && link.length ? { link } : {}),
      ...(link && link.length && line.chordWordIndices
        ? { chordWordIndices: { ...line.chordWordIndices } }
        : {}),
    }
  })
  return { id, name: `${section.name} copy`, bars, lyrics }
}

export function emptyStructure(): MusicStructure {
  return { version: 0.2, data: { key: 'C', defaultTimeSig: [4, 4], arrangement: [], sections: [] } }
}
