import type { Bar } from '@/lib/music'
import { renderChord } from '@/lib/music'
import { cn } from '@/lib/utils'

interface Props {
  bars: Bar[]
  musicKey: string
  link?: number[]
  anchorWordIndex?: number
  lineWords: string[]
  onLink: (link: number[]) => void
  onUnlink: () => void
  onUpdateAnchor: (wordIndex: number) => void
}

function barLabel(bar: Bar, musicKey: string): string {
  return bar.notes.map((n) => renderChord(n.chord, musicKey)).join(' ')
}

/** Inline chip picker for linking a lyric line to bars in its section, and
 *  (once linked) choosing which word the first linked bar's chord anchors to. */
export default function BarLinkPicker({
  bars,
  musicKey,
  link,
  anchorWordIndex,
  lineWords,
  onLink,
  onUnlink,
  onUpdateAnchor,
}: Props) {
  const linked = new Set(link ?? [])

  function toggleBar(barId: number) {
    if (linked.has(barId)) {
      const next = (link ?? []).filter((id) => id !== barId)
      if (next.length) onLink(next)
      else onUnlink()
    } else {
      onLink([...(link ?? []), barId])
    }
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

      {linked.size > 0 && lineWords.length > 0 && (
        <>
          <p className="text-xs text-muted-foreground mb-1.5">
            Word the first chord sits above
          </p>
          <div className="flex flex-wrap gap-1.5">
            {lineWords.map((word, i) => (
              <button
                key={i}
                onClick={() => onUpdateAnchor(i)}
                className={cn(
                  'text-xs px-2 py-1 rounded-md border transition-colors',
                  (anchorWordIndex ?? 0) === i
                    ? 'bg-primary border-primary text-primary-foreground'
                    : 'border-border bg-background text-muted-foreground hover:border-primary/60'
                )}
              >
                {word}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
