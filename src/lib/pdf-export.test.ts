import { describe, expect, it } from 'vitest'
import { buildSongPdf } from '@/lib/pdf-export'
import type { MusicStructure } from '@/lib/music'

function numberModeStructureWithAccidentals(): MusicStructure {
  return {
    version: 0.2,
    data: {
      key: 'Number',
      defaultTimeSig: [4, 4],
      arrangement: [1],
      sections: [
        {
          id: 1,
          name: 'Verse 1',
          bars: [
            {
              id: 1,
              timeSignature: [4, 4],
              notes: [
                { chord: { note: '7', accidental: 'b' } }, // renders '♭7'
                { chord: { note: '1' } },
                { chord: { note: '4', accidental: '#' } }, // renders '♯4'
                { chord: { note: '5' } },
              ],
            },
          ],
          lyrics: [],
        },
      ],
    },
  }
}

describe('buildSongPdf', () => {
  it('does not corrupt the whole line when a Number-mode chord has an accidental', () => {
    // jsPDF's standard-14 fonts use WinAnsiEncoding, which has no glyph for
    // '♯'/'♭'. Any character outside that encoding makes jsPDF fall back to
    // emitting the *entire* string as raw UTF-16BE code units — recognizable
    // as an 0x00 byte before every character. Before the fix this made a whole
    // bar line render as garbage in a PDF viewer, not just the accidental.
    const bytes = buildSongPdf('Song', '', numberModeStructureWithAccidentals(), 'chords')
    const raw = Buffer.from(bytes).toString('latin1')

    const utf16beNullPrefix = /\(\x00/
    expect(raw).not.toMatch(utf16beNullPrefix)

    // The transliterated bar line should appear as plain, readable text.
    expect(raw).toContain('(|| b7 1 #4 5 ||) Tj')
  })

  it('leaves named-key chords (no accidental glyphs involved) unaffected', () => {
    const structure: MusicStructure = {
      version: 0.2,
      data: {
        key: 'C',
        defaultTimeSig: [4, 4],
        arrangement: [1],
        sections: [
          {
            id: 1,
            name: 'Verse 1',
            bars: [
              {
                id: 1,
                timeSignature: [4, 4],
                notes: [
                  { chord: { note: '1' } },
                  { chord: { note: '4' } },
                  { chord: { note: '5' } },
                  { chord: { note: '1' } },
                ],
              },
            ],
            lyrics: [],
          },
        ],
      },
    }

    const bytes = buildSongPdf('Song', '', structure, 'chords')
    const raw = Buffer.from(bytes).toString('latin1')
    expect(raw).toContain('(|| C F G C ||) Tj')
  })
})
