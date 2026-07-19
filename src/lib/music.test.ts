import { describe, expect, it } from 'vitest'
import {
  type MusicStructure,
  type Section,
  buildPreviewText,
  cloneSection,
  degreeToNoteName,
  emptyBar,
  renderArrangement,
  renderChord,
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
})

describe('degreeToNoteName', () => {
  it('uses flat names in flat keys and sharp names in sharp keys', () => {
    expect(degreeToNoteName('4', 'Bb')).toBe('Eb')
    expect(degreeToNoteName('7', 'E')).toBe('D#')
  })

  it('wraps around the octave with accidentals', () => {
    expect(degreeToNoteName('7', 'C', '#')).toBe('C')
    expect(degreeToNoteName('1', 'C', 'b')).toBe('B')
  })

  it('falls back to ? for unknown keys', () => {
    expect(degreeToNoteName('1', 'H#')).toBe('?')
  })
})

describe('renderArrangement', () => {
  it('labels the time signature only when it changes', () => {
    const section: Section = {
      id: 1,
      name: 'Verse',
      bars: [emptyBar(4), emptyBar(3), emptyBar(3)],
    }
    const [rendered] = renderArrangement(structureWith([section], [1]))
    expect(rendered.bars.map((b) => b.tsLabel)).toEqual([null, '(3/4)', null])
  })

  it('skips arrangement entries without a matching section', () => {
    const section: Section = { id: 1, name: 'Verse', bars: [emptyBar()] }
    const rendered = renderArrangement(structureWith([section], [99, 1]))
    expect(rendered).toHaveLength(1)
    expect(rendered[0].name).toBe('Verse')
  })
})

describe('buildPreviewText', () => {
  it('produces the exact preview format', () => {
    const verse: Section = {
      id: 1,
      name: 'Verse',
      bars: [
        {
          timeSignature: [4, 4],
          notes: [
            { chord: { note: '1' } },
            { chord: { note: '-' } },
            { chord: { note: '6', quality: 'min' } },
            { chord: { note: '-' } },
          ],
        },
        {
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
      bars: [
        {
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
})

describe('cloneSection', () => {
  it('deep-copies bars and appends " copy" to the name', () => {
    const source: Section = {
      id: 1,
      name: 'Verse',
      bars: [
        { timeSignature: [4, 4], notes: [{ chord: { note: '1' } }] },
      ],
    }
    const clone = cloneSection(source, 2)
    expect(clone.id).toBe(2)
    expect(clone.name).toBe('Verse copy')
    clone.bars[0].notes[0].chord.note = '5'
    expect(source.bars[0].notes[0].chord.note).toBe('1')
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
