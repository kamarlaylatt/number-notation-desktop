import { describe, expect, it } from 'vitest'
import {
  type Chord,
  type MusicStructure,
  type Section,
  ESSENTIAL_CHORDS,
  KEY_OPTIONS,
  UNLINKED_WORD_INDEX,
  buildPreviewText,
  cloneSection,
  degreeToNoteName,
  emptyBar,
  formatKeyLabel,
  isPresetQuality,
  parseChordInput,
  renderArrangement,
  renderChord,
  renderCleanLyricLine,
  renderLyricsOnly,
  withAppendedEmptyBar,
  withNotationStyle,
} from '@/lib/music'

function structureWith(
  sections: Section[],
  arrangement: number[],
  key = 'C',
  defaultTimeSig: [number, number] = [4, 4],
): MusicStructure {
  return { version: 0.1, data: { key, defaultTimeSig, arrangement, sections } }
}

describe('renderChord', () => {
  it('renders scale degrees in Number mode', () => {
    expect(renderChord({ note: '6', quality: 'min' }, 'Number')).toBe('6m')
    expect(renderChord({ note: '7', accidental: 'b' }, 'Number')).toBe('♭7')
    expect(renderChord({ note: '-' }, 'Number')).toBe('-')
  })

  it('renders note names in a key', () => {
    expect(renderChord({ note: '1' }, 'C')).toBe('C')
    expect(renderChord({ note: '6', quality: 'min' }, 'C')).toBe('Am')
    expect(renderChord({ note: '5', quality: 'dom7' }, 'C')).toBe('G7')
  })

  it('renders slash chords with a bass degree', () => {
    expect(renderChord({ note: '1', baseDegree: '3' }, 'Number')).toBe('1/3')
    expect(renderChord({ note: '1', baseDegree: '3', baseAccidental: 'b' }, 'Number')).toBe('1/♭3')
    expect(renderChord({ note: '1', baseDegree: '3' }, 'C')).toBe('C/E')
  })

  it('omits the slash when baseDegree is "-" or unset', () => {
    expect(renderChord({ note: '1' }, 'Number')).toBe('1')
    expect(renderChord({ note: '1', baseDegree: '-' }, 'Number')).toBe('1')
    expect(renderChord({ note: '1' }, 'C')).toBe('C')
  })

  it('renders a custom (non-preset) quality verbatim as the suffix', () => {
    expect(renderChord({ note: '1', quality: 'sus2#11' }, 'Number')).toBe('1sus2#11')
    expect(renderChord({ note: '1', quality: 'sus2#11' }, 'C')).toBe('Csus2#11')
  })

  it('still renders presets via QUALITY_SUFFIX when quality is a preset name', () => {
    expect(renderChord({ note: '6', quality: 'min' }, 'Number')).toBe('6m')
    expect(renderChord({ note: '5', quality: 'dom7' }, 'C')).toBe('G7')
  })
})

describe('ESSENTIAL_CHORDS', () => {
  it('offers the curated modern-pop set in a named key', () => {
    const byGroup = Object.fromEntries(
      ESSENTIAL_CHORDS.map(group => [
        group.label,
        group.chords.map(chord => renderChord(chord, 'C')),
      ]),
    )
    expect(byGroup).toEqual({
      Triads: ['C', 'G', 'Am', 'Em', 'F', 'Dm'],
      Sevenths: ['C7', 'Cmaj7', 'F7', 'G7'],
      Borrowed: ['Cm', 'D', 'E', 'E♭', 'Fm', 'A', 'A♭', 'B♭'],
    })
  })

  it('renders a distinct, non-rest chord in every key', () => {
    for (const key of KEY_OPTIONS) {
      const labels = ESSENTIAL_CHORDS.flatMap(group =>
        group.chords.map(chord => renderChord(chord, key)),
      )
      expect(labels).not.toContain('-')
      expect(new Set(labels).size).toBe(labels.length)
    }
  })

  it('uses preset qualities only, so every button keeps a canonical label', () => {
    for (const group of ESSENTIAL_CHORDS)
      for (const chord of group.chords) expect(isPresetQuality(chord.quality ?? '')).toBe(true)
  })
})

describe('parseChordInput', () => {
  it('round-trips renderChord output in Number mode', () => {
    const chords: Chord[] = [
      { note: '1' },
      { note: '6', quality: 'min' },
      { note: '7', accidental: 'b' },
      { note: '5', quality: 'dom7', baseDegree: '3' },
      { note: '1', quality: 'sus2#11' },
      { note: '-' },
    ]
    for (const chord of chords) {
      expect(parseChordInput(renderChord(chord, 'Number'), 'Number')).toEqual(chord)
    }
  })

  it('round-trips renderChord output in a sharp-preferring and a flat key', () => {
    const shared: Chord[] = [
      { note: '1' },
      { note: '6', quality: 'min' },
      { note: '5', quality: 'dom7', baseDegree: '3' },
    ]
    for (const key of ['E', 'Bb']) {
      for (const chord of shared) {
        expect(parseChordInput(renderChord(chord, key), key)).toEqual(chord)
      }
    }
    // Accidentals are only unambiguous to reconstruct from letter-name text when
    // the rendered spelling doesn't coincide with another degree's spelling in
    // that key (see the "prefers the natural-tier match" note below) — these two
    // are unambiguous in their respective keys.
    expect(parseChordInput(renderChord({ note: '4', accidental: '#' }, 'E'), 'E')).toEqual({
      note: '4',
      accidental: '#',
    })
    expect(parseChordInput(renderChord({ note: '3', accidental: 'b' }, 'Bb'), 'Bb')).toEqual({
      note: '3',
      accidental: 'b',
    })
  })

  it('prefers the natural-tier match when a note name is enharmonically ambiguous', () => {
    // In key Bb, degree 5 flatted ("E") and degree 4 sharped also render as "E" —
    // typed text can't distinguish them, so parsing deterministically prefers the
    // no-accidental-first, then-flat-before-sharp priority order.
    expect(parseChordInput('E', 'Bb')).toEqual({ note: '5', accidental: 'b' })
  })

  it('normalizes casing on commit', () => {
    expect(parseChordInput('am7/c', 'C')).toEqual({
      note: '6',
      quality: 'min7',
      baseDegree: '1',
      baseAccidental: undefined,
    })
    expect(parseChordInput('am7/c', 'C')).toEqual(parseChordInput('Am7/C', 'C'))
  })

  it('preserves custom quality text verbatim', () => {
    expect(parseChordInput('Cadd9#11', 'C')).toEqual({
      note: '1',
      accidental: undefined,
      quality: 'add9#11',
      baseDegree: undefined,
      baseAccidental: undefined,
    })
  })

  it('treats blank or "-" input as a rest', () => {
    expect(parseChordInput('', 'C')).toEqual({ note: '-' })
    expect(parseChordInput('  ', 'Number')).toEqual({ note: '-' })
    expect(parseChordInput('-', 'C')).toEqual({ note: '-' })
  })

  it('rejects unresolvable or malformed text', () => {
    expect(parseChordInput('hello', 'C')).toBeNull()
    expect(parseChordInput('H', 'C')).toBeNull()
    expect(parseChordInput('Am7/', 'C')).toBeNull()
    expect(parseChordInput('Am7/H', 'C')).toBeNull()
    expect(parseChordInput('9', 'Number')).toBeNull()
  })
})

describe('degreeToNoteName', () => {
  it('uses flat names in flat keys and sharp names in sharp keys', () => {
    expect(degreeToNoteName('4', 'Bb')).toBe('E♭')
    expect(degreeToNoteName('7', 'E')).toBe('D♯')
  })

  it('wraps around the octave with accidentals', () => {
    expect(degreeToNoteName('7', 'C', '#')).toBe('C')
    expect(degreeToNoteName('1', 'C', 'b')).toBe('B')
  })

  it('falls back to ? for unknown keys', () => {
    expect(degreeToNoteName('1', 'H#')).toBe('?')
  })
})

describe('formatKeyLabel', () => {
  it('renders flat keys with a real flat glyph', () => {
    expect(formatKeyLabel('Db')).toBe('D♭')
    expect(formatKeyLabel('Bb')).toBe('B♭')
  })

  it('leaves natural keys and "Number" untouched', () => {
    expect(formatKeyLabel('C')).toBe('C')
    expect(formatKeyLabel('Number')).toBe('Number')
  })
})

describe('renderArrangement', () => {
  it('labels the time signature only when it changes', () => {
    const section: Section = {
      id: 1,
      name: 'Verse',
      bars: [emptyBar(4, 1), emptyBar(3, 2), emptyBar(3, 3)],
      lyrics: [],
    }
    const [rendered] = renderArrangement(structureWith([section], [1]))
    expect(rendered.bars.map((b) => b.tsLabel)).toEqual([null, '(3/4)', null])
  })

  it('skips arrangement entries without a matching section', () => {
    const section: Section = { id: 1, name: 'Verse', bars: [emptyBar()], lyrics: [] }
    const rendered = renderArrangement(structureWith([section], [99, 1]))
    expect(rendered).toHaveLength(1)
    expect(rendered[0].name).toBe('Verse')
  })

  it('resolves lyric links to their bars in section order, ignoring link order', () => {
    const section: Section = {
      id: 1,
      name: 'Verse',
      bars: [emptyBar(4, 1), emptyBar(4, 2), emptyBar(4, 3)],
      lyrics: [
        { id: 1, text: 'Give thanks', link: [3, 1] },
        { id: 2, text: 'unlinked line' },
      ],
    }
    const [rendered] = renderArrangement(structureWith([section], [1]))
    expect(rendered.lyricLines[0].linked).toBe(true)
    expect(rendered.lyricLines[0].chords).toEqual([
      ['-', '-', '-', '-'],
      ['-', '-', '-', '-'],
    ])
    expect(rendered.lyricLines[1].linked).toBe(false)
    expect(rendered.lyricLines[1].chords).toEqual([])
  })
})

describe('buildPreviewText', () => {
  it('produces the exact preview format', () => {
    const verse: Section = {
      id: 1,
      name: 'Verse',
      lyrics: [],
      bars: [
        {
          id: 1,
          timeSignature: [4, 4],
          notes: [
            { chord: { note: '1' } },
            { chord: { note: '-' } },
            { chord: { note: '6', quality: 'min' } },
            { chord: { note: '-' } },
          ],
        },
        {
          id: 2,
          timeSignature: [3, 4],
          notes: [
            { chord: { note: '4' } },
            { chord: { note: '5' } },
            { chord: { note: '-' } },
          ],
        },
      ],
    }
    const chorus: Section = {
      id: 2,
      name: 'Chorus',
      lyrics: [],
      bars: [
        {
          id: 1,
          timeSignature: [4, 4],
          notes: [
            { chord: { note: '1' } },
            { chord: { note: '5' } },
            { chord: { note: '6', quality: 'min' } },
            { chord: { note: '4' } },
          ],
        },
      ],
    }
    const text = buildPreviewText(structureWith([verse, chorus], [1, 2, 1]))
    expect(text).toBe(
      'Verse\n|| C - Am - | (3/4) F G - ||\n\n' +
        'Chorus\n|| C G Am F ||\n\n' +
        'Verse\n|| C - Am - | (3/4) F G - ||',
    )
  })

  it('renders chords above each line for "cl" mode, plain text if unlinked', () => {
    const verse: Section = {
      id: 1,
      name: 'Verse',
      lyrics: [
        { id: 1, text: 'Give thanks', link: [1] },
        { id: 2, text: 'with a grateful heart' },
      ],
      bars: [
        {
          id: 1,
          timeSignature: [4, 4],
          notes: [{ chord: { note: '1' } }, { chord: { note: '6', quality: 'min' } }],
        },
      ],
    }
    const text = buildPreviewText(structureWith([verse], [1]), 'cl')
    expect(text).toBe('Verse\nC Am |\nGive thanks\n\nwith a grateful heart')
  })

  it('renders plain lyric text for "lyrics" mode', () => {
    const verse: Section = {
      id: 1,
      name: 'Verse',
      lyrics: [
        { id: 1, text: 'Give thanks', link: [1] },
        { id: 2, text: 'with a grateful heart' },
      ],
      bars: [{ id: 1, timeSignature: [4, 4], notes: [{ chord: { note: '1' } }] }],
    }
    const text = buildPreviewText(structureWith([verse], [1]), 'lyrics')
    expect(text).toBe('Verse\nGive thanks\nwith a grateful heart')
  })

  it('renders each chord above its word for "clean" mode', () => {
    const verse: Section = {
      id: 1,
      name: 'Verse',
      lyrics: [{ id: 1, text: 'Give thanks', link: [1, 2] }],
      bars: [
        { id: 1, timeSignature: [4, 4], notes: [{ chord: { note: '1' } }] },
        { id: 2, timeSignature: [4, 4], notes: [{ chord: { note: '6', quality: 'min' } }] },
      ],
    }
    const text = buildPreviewText(structureWith([verse], [1]), 'clean')
    expect(text).toBe('Verse\nC    Am    \nGive thanks')
  })

  it('falls back to "(no lines yet)" when a section has no lyrics', () => {
    const verse: Section = {
      id: 1,
      name: 'Verse',
      lyrics: [],
      bars: [{ id: 1, timeSignature: [4, 4], notes: [{ chord: { note: '1' } }] }],
    }
    expect(buildPreviewText(structureWith([verse], [1]), 'cl')).toBe('Verse\n(no lines yet)')
    expect(buildPreviewText(structureWith([verse], [1]), 'lyrics')).toBe('Verse\n(no lines yet)')
    expect(buildPreviewText(structureWith([verse], [1]), 'clean')).toBe('Verse\n(no lines yet)')
  })

  it('renders rests as "/" instead of "-" in "chords" mode when notationStyle is "slash"', () => {
    const verse: Section = {
      id: 1,
      name: 'Verse',
      lyrics: [],
      bars: [
        {
          id: 1,
          timeSignature: [4, 4],
          notes: [
            { chord: { note: '1' } },
            { chord: { note: '-' } },
            { chord: { note: '6', quality: 'min' } },
            { chord: { note: '-' } },
          ],
        },
      ],
    }
    const text = buildPreviewText(structureWith([verse], [1]), 'chords', 'slash')
    expect(text).toBe('Verse\n|| C / Am / ||')
  })

  it('renders rests as "/" above linked lyric lines in "cl" mode when notationStyle is "slash"', () => {
    const verse: Section = {
      id: 1,
      name: 'Verse',
      lyrics: [{ id: 1, text: 'Give thanks', link: [1] }],
      bars: [
        {
          id: 1,
          timeSignature: [4, 4],
          notes: [{ chord: { note: '1' } }, { chord: { note: '-' } }],
        },
      ],
    }
    const text = buildPreviewText(structureWith([verse], [1]), 'cl', 'slash')
    expect(text).toBe('Verse\nC / |\nGive thanks')
  })

  it('leaves "clean" and "lyrics" modes unaffected by notationStyle (no rests ever shown there)', () => {
    const verse: Section = {
      id: 1,
      name: 'Verse',
      lyrics: [{ id: 1, text: 'Give thanks', link: [1, 2] }],
      bars: [
        { id: 1, timeSignature: [4, 4], notes: [{ chord: { note: '1' } }, { chord: { note: '-' } }] },
        { id: 2, timeSignature: [4, 4], notes: [{ chord: { note: '6', quality: 'min' } }] },
      ],
    }
    const structure = structureWith([verse], [1])
    expect(buildPreviewText(structure, 'clean', 'slash')).toBe(buildPreviewText(structure, 'clean', 'dash'))
    expect(buildPreviewText(structure, 'lyrics', 'slash')).toBe(buildPreviewText(structure, 'lyrics', 'dash'))
  })
})

describe('withNotationStyle', () => {
  it('is a no-op for "dash", the sentinel\'s own value', () => {
    const chords = ['C', '-', 'Am', '-']
    expect(withNotationStyle(chords, 'dash')).toBe(chords)
  })

  it('swaps only the rest sentinel "-" for "/" under "slash", leaving real chords untouched', () => {
    expect(withNotationStyle(['C', '-', 'Am', '-'], 'slash')).toEqual(['C', '/', 'Am', '/'])
  })
})

describe('cloneSection', () => {
  it('deep-copies bars and appends " copy" to the name', () => {
    const source: Section = {
      id: 1,
      name: 'Verse',
      lyrics: [{ id: 1, text: 'Give thanks', link: [1] }],
      bars: [
        { id: 1, timeSignature: [4, 4], notes: [{ chord: { note: '1' } }] },
      ],
    }
    const clone = cloneSection(source, 2)
    expect(clone.id).toBe(2)
    expect(clone.name).toBe('Verse copy')
    clone.bars[0].notes[0].chord.note = '5'
    expect(source.bars[0].notes[0].chord.note).toBe('1')
  })

  it('remaps lyric links to the clone\'s own bar ids', () => {
    const source: Section = {
      id: 1,
      name: 'Verse',
      lyrics: [{ id: 1, text: 'Give thanks', link: [7] }],
      bars: [{ id: 7, timeSignature: [4, 4], notes: [{ chord: { note: '1' } }] }],
    }
    const clone = cloneSection(source, 2)
    expect(clone.bars[0].id).toBe(1)
    expect(clone.lyrics[0].link).toEqual([1])
  })
})

describe('emptyBar', () => {
  it('creates the requested number of rest beats', () => {
    const bar = emptyBar(3)
    expect(bar.timeSignature).toEqual([3, 4])
    expect(bar.notes).toHaveLength(3)
    expect(bar.notes.every((n) => n.chord.note === '-')).toBe(true)
  })
})

describe('withAppendedEmptyBar', () => {
  it('appends a blank bar inheriting the last bar time signature and next id', () => {
    const section: Section = {
      id: 1,
      name: 'Verse',
      bars: [emptyBar(4, 2), emptyBar(3, 7)],
      lyrics: [],
    }
    const next = withAppendedEmptyBar(section)
    expect(next.bars).toHaveLength(3)
    expect(next.bars[2].id).toBe(8)
    expect(next.bars[2].timeSignature).toEqual([3, 4])
    expect(next.bars[2].notes).toHaveLength(3)
    expect(next.bars[2].notes.every((n) => n.chord.note === '-')).toBe(true)
    // Immutable: the original section is untouched.
    expect(section.bars).toHaveLength(2)
  })

  it('falls back to the song default time signature when the section has no bars', () => {
    const section: Section = { id: 1, name: 'Intro', bars: [], lyrics: [] }
    const next = withAppendedEmptyBar(section, [6, 8])
    expect(next.bars).toHaveLength(1)
    expect(next.bars[0].id).toBe(1)
    expect(next.bars[0].timeSignature).toEqual([6, 8])
    expect(next.bars[0].notes).toHaveLength(6)
  })
})

describe('renderCleanLyricLine', () => {
  function renderedBars(...chordsPerBar: string[][]) {
    return chordsPerBar.map((chords, i) => ({ tsLabel: null, chords, barId: i + 1 }))
  }

  it('defaults each chord to its own sequence position as a word index', () => {
    const line = { id: 1, text: 'Give thanks with a grateful heart', link: [1, 2] }
    const bars = renderedBars(['G'], ['D'])
    const { words } = renderCleanLyricLine(line, bars)
    expect(words.map((w) => w.word)).toEqual([
      'Give', 'thanks', 'with', 'a', 'grateful', 'heart',
    ])
    expect(words[0]).toEqual({ word: 'Give', chordsAbove: ['G'] })
    expect(words[1]).toEqual({ word: 'thanks', chordsAbove: ['D'] })
    expect(words[2]).toEqual({ word: 'with', chordsAbove: [] })
  })

  it('places each chord above its explicitly assigned word, arbitrary order allowed', () => {
    const line = {
      id: 1,
      text: 'Give thanks with a grateful heart',
      link: [1, 2],
      chordWordIndices: { 0: 0, 1: 4 },
    }
    const bars = renderedBars(['G'], ['D'])
    const { words } = renderCleanLyricLine(line, bars)
    expect(words[0]).toEqual({ word: 'Give', chordsAbove: ['G'] })
    expect(words[1].chordsAbove).toEqual([])
    expect(words[4]).toEqual({ word: 'grateful', chordsAbove: ['D'] })
  })

  it('ignores rests but keeps the only non-rest chord in a bar', () => {
    const line = { id: 1, text: 'One word', link: [1] }
    const bars = renderedBars(['-', '-', 'Am', '-'])
    const { words } = renderCleanLyricLine(line, bars)
    expect(words[0].chordsAbove).toEqual(['Am'])
  })

  it('surfaces every chord change within a single bar, not just the first', () => {
    const line = { id: 1, text: 'Give thanks with a grateful heart', link: [1, 2] }
    const bars = renderedBars(['G', '-', 'Em', '-'], ['D', '-', '-', '-'])
    const { words } = renderCleanLyricLine(line, bars)
    expect(words[0].chordsAbove).toEqual(['G'])
    expect(words[1].chordsAbove).toEqual(['Em'])
    expect(words[2].chordsAbove).toEqual(['D'])
  })

  it('stacks multiple chords assigned to the same word, in sequence order', () => {
    const line = {
      id: 1,
      text: 'My heart',
      link: [1, 2],
      chordWordIndices: { 0: 0, 1: 0 },
    }
    const bars = renderedBars(['C'], ['Em'])
    const { words } = renderCleanLyricLine(line, bars)
    expect(words[0]).toEqual({ word: 'My', chordsAbove: ['C', 'Em'] })
    expect(words[1].chordsAbove).toEqual([])
  })

  it('puts a chord assigned to the word-count index into trailingChords', () => {
    const line = {
      id: 1,
      text: 'One word',
      link: [1, 2],
      chordWordIndices: { 0: 0, 1: 2 },
    }
    const bars = renderedBars(['G'], ['D'])
    const { words, trailingChords } = renderCleanLyricLine(line, bars)
    expect(words).toHaveLength(2)
    expect(trailingChords).toEqual(['D'])
  })

  it('hides a chord entirely when explicitly set to UNLINKED_WORD_INDEX, even at its default position', () => {
    const line = {
      id: 1,
      text: 'Give thanks',
      link: [1, 2],
      chordWordIndices: { 0: UNLINKED_WORD_INDEX },
    }
    const bars = renderedBars(['G'], ['D'])
    const { words, trailingChords } = renderCleanLyricLine(line, bars)
    expect(words[0].chordsAbove).toEqual([])
    expect(words[1].chordsAbove).toEqual(['D'])
    expect(trailingChords).toEqual([])
  })

  it('drops chords whose assigned word index falls past the trailing slot', () => {
    const line = { id: 1, text: 'Two words', link: [1, 2], chordWordIndices: { 0: 1, 1: 5 } }
    const bars = renderedBars(['G'], ['D'])
    const { words, trailingChords } = renderCleanLyricLine(line, bars)
    expect(words).toHaveLength(2)
    expect(words[1].chordsAbove).toEqual(['G'])
    expect(trailingChords).toEqual([])
  })

  it('resolves links in section order regardless of link-array order', () => {
    const line = { id: 1, text: 'Give thanks', link: [2, 1] }
    const bars = renderedBars(['G'], ['D'])
    const { words } = renderCleanLyricLine(line, bars)
    expect(words[0].chordsAbove).toEqual(['G'])
    expect(words[1].chordsAbove).toEqual(['D'])
  })

  it('returns no chords for an unlinked line', () => {
    const line = { id: 1, text: 'Give thanks' }
    const { words } = renderCleanLyricLine(line, renderedBars(['G']))
    expect(words.every((w) => w.chordsAbove.length === 0)).toBe(true)
  })
})

describe('renderLyricsOnly', () => {
  it('returns plain section name + lyric text, no chords', () => {
    const section: Section = {
      id: 1,
      name: 'Verse',
      bars: [emptyBar(4, 1)],
      lyrics: [{ id: 1, text: 'Give thanks', link: [1] }, { id: 2, text: 'unlinked' }],
    }
    const structure: MusicStructure = {
      version: 0.2,
      data: { key: 'C', defaultTimeSig: [4, 4], arrangement: [1], sections: [section] },
    }
    expect(renderLyricsOnly(structure)).toEqual([
      { sectionName: 'Verse', lines: ['Give thanks', 'unlinked'] },
    ])
  })
})
