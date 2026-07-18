export type Degree = '-' | '1' | '2' | '3' | '4' | '5' | '6' | '7'
export type Accidental = '#' | 'b'
export type Quality =
  | 'maj' | 'min' | 'dim' | 'aug'
  | 'dom7' | 'maj7' | 'min7'
  | 'sus2' | 'sus4' | 'add9'

export interface Chord {
  note: Degree
  accidental?: Accidental
  quality?: Quality
}

export interface NoteWrap {
  chord: Chord
}

export interface Bar {
  timeSignature: [number, number]
  notes: NoteWrap[]
}

export interface Section {
  id: number
  name: string
  bars: Bar[]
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

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11] as const

// Note names to use when deriving chords in a given key
const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const NOTE_NAMES_FLAT  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

// F, Bb, Eb, Ab, Db, Gb use flat names for derived notes
const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb'])

// Map any key name (including legacy sharp names) to semitone 0–11
const KEY_SEMITONE: Record<string, number> = {
  'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3,
  'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8,
  'A': 9, 'A#': 10, 'Bb': 10, 'B': 11, 'Cb': 11,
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

export function degreeToNoteName(
  degree: Exclude<Degree, '-'>,
  key: string,
  accidental?: Accidental,
): string {
  const keyIndex = KEY_SEMITONE[key]
  if (keyIndex === undefined) return '?'
  let noteIndex = (keyIndex + MAJOR_SCALE[parseInt(degree) - 1]) % 12
  if (accidental === '#') noteIndex = (noteIndex + 1) % 12
  if (accidental === 'b') noteIndex = (noteIndex + 11) % 12
  // b accidental → flat names; # accidental → sharp names; else follow the key
  const useFlat = accidental === 'b' ? true : accidental === '#' ? false : FLAT_KEYS.has(key)
  return useFlat ? NOTE_NAMES_FLAT[noteIndex] : NOTE_NAMES_SHARP[noteIndex]
}

function renderNumberChord(chord: Chord): string {
  const acc = chord.accidental === '#' ? '♯' : chord.accidental === 'b' ? '♭' : ''
  const suffix = chord.quality ? QUALITY_SUFFIX[chord.quality] : ''
  return acc + chord.note + suffix
}

export function renderChord(chord: Chord, key: string): string {
  if (chord.note === '-') return '-'
  if (key === 'Number') return renderNumberChord(chord)
  const root = degreeToNoteName(chord.note, key, chord.accidental)
  return root + (chord.quality ? QUALITY_SUFFIX[chord.quality] : '')
}

export function sameTimeSig(a: [number, number], b: [number, number]): boolean {
  return a[0] === b[0] && a[1] === b[1]
}

export function buildPreviewText(structure: MusicStructure): string {
  const { key, arrangement, sections } = structure.data
  const defaultTimeSig: [number, number] = structure.data.defaultTimeSig ?? [4, 4]
  const sectionById = Object.fromEntries(sections.map((s) => [s.id, s]))

  const blocks: string[] = []

  for (const sectionId of arrangement) {
    const section = sectionById[sectionId]
    if (!section) continue

    let prevTs: [number, number] = defaultTimeSig
    const barParts: string[] = []

    for (const bar of section.bars) {
      const ts = bar.timeSignature
      const tsLabel = !sameTimeSig(prevTs, ts) ? `(${ts[0]}/${ts[1]}) ` : ''
      const chords = bar.notes.map((n) => renderChord(n.chord, key))
      barParts.push(`${tsLabel}${chords.join(' ')}`)
      prevTs = ts
    }

    const line = `|| ${barParts.join(' | ')} ||`
    blocks.push(`${section.name}\n${line}`)
  }

  return blocks.join('\n\n')
}

export function emptyBar(beats = 4): Bar {
  return {
    timeSignature: [beats, 4],
    notes: Array.from({ length: beats }, () => ({ chord: { note: '-' as Degree } })),
  }
}

export function emptySection(id: number): Section {
  return { id, name: 'New Section', bars: [emptyBar()] }
}

export function cloneSection(section: Section, id: number): Section {
  return {
    id,
    name: `${section.name} copy`,
    bars: section.bars.map((bar) => ({
      timeSignature: bar.timeSignature,
      notes: bar.notes.map((noteWrap) => ({ chord: { ...noteWrap.chord } })),
    })),
  }
}

export function emptyStructure(): MusicStructure {
  return { version: 0.1, data: { key: 'C', defaultTimeSig: [4, 4], arrangement: [], sections: [] } }
}
