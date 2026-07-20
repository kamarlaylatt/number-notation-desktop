import { useState } from 'react'
import { type Bar, linkedChords, renderChord } from '@/lib/music'
import { cn } from '@/lib/utils'

interface Props {
  bars: Bar[]
  musicKey: string
  link?: number[]
  chordWordIndices?: Record<number, number>
  lineWords: string[]
  onLink: (link: number[]) => void
  onUnlink: () => void
  onSetChordWord: (chordIndex: number, wordIndex: number) => void
}

function barLabel(bar: Bar, musicKey: string): string {
  return bar.notes.map((n) => renderChord(n.chord, musicKey)).join(' ')
}

/** Inline chip picker for linking a lyric line to bars in its section, and
 *  (once linked) assigning each chord in that link to the specific word it
 *  sits above in "Clean L" mode — tap a chord, then tap its word. */
export default function BarLinkPicker({
  bars,
  musicKey,
  link,
  chordWordIndices,
  lineWords,
  onLink,
  onUnlink,
  onSetChordWord,
}: Props) {
  const [armedChordIndex, setArmedChordIndex] = useState<number | null>(null)
  const linked = new Set(link ?? [])
  const chords = linkedChords(bars, link, musicKey)

  function toggleBar(barId: number) {
    setArmedChordIndex(null)
    if (linked.has(barId)) {
      const next = (link ?? []).filter((id) => id !== barId)
      if (next.length) onLink(next)
      else onUnlink()
    } else {
      onLink([...(link ?? []), barId])
    }
  }

  function wordIndexForChord(chordIndex: number): number {
    return chordWordIndices?.[chordIndex] ?? chordIndex
  }

  return (
    <div className="mt-1 mb-2 p-2.5 rounded-md border border-primary/30 bg-primary/5">
      <p className="text-xs text-muted-foreground mb-2">Bars this line covers</p>
      <div className="flex flex-wrap items-center gap-1 mb-2">
        {bars.map((bar, i) => (
          <div key={bar.id} className="flex items-center gap-1">
            {i > 0 && <span className="text-muted-foreground text-xs">|</span>}
            <button
              onClick={() => toggleBar(bar.id)}
              className={cn(
                'text-xs font-mono px-2 py-1 rounded-md border transition-colors whitespace-nowrap',
                linked.has(bar.id)
                  ? 'bg-primary border-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:border-primary/60'
              )}
            >
              {barLabel(bar, musicKey)}
            </button>
          </div>
        ))}
      </div>

      {chords.length > 0 && lineWords.length > 0 && (
        <>
          <p className="text-xs text-muted-foreground mb-1.5">
            Tap a chord, then tap the word it sits above
          </p>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {chords.map((chord, i) => (
              <button
                key={i}
                onClick={() => setArmedChordIndex(armedChordIndex === i ? null : i)}
                className={cn(
                  'text-xs font-mono px-2 py-1 rounded-md border transition-colors',
                  armedChordIndex === i
                    ? 'bg-primary border-primary text-primary-foreground ring-2 ring-primary/40'
                    : 'border-border bg-background text-primary hover:border-primary/60'
                )}
              >
                {chord}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {lineWords.map((word, wordIndex) => {
              const assignedChordIndex = chords.findIndex(
                (_, chordIndex) => wordIndexForChord(chordIndex) === wordIndex
              )
              return (
                <button
                  key={wordIndex}
                  onClick={() => {
                    if (armedChordIndex === null) return
                    onSetChordWord(armedChordIndex, wordIndex)
                    setArmedChordIndex(null)
                  }}
                  className={cn(
                    'text-xs px-2 py-1 rounded-md border transition-colors',
                    assignedChordIndex !== -1
                      ? 'border-primary/40 bg-primary/10 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:border-primary/60'
                  )}
                >
                  {word}
                  {assignedChordIndex !== -1 ? ` · ${chords[assignedChordIndex]}` : ''}
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
