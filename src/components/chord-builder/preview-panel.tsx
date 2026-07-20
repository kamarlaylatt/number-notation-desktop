import { MusicStructure, renderArrangement, renderCleanLyricLine, renderLyricsOnly } from '@/lib/music'
import { cn } from '@/lib/utils'

export type PreviewMode = 'chords' | 'cl' | 'clean' | 'lyrics'

interface Props {
  structure: MusicStructure
  mode: PreviewMode
  onModeChange: (mode: PreviewMode) => void
}

const MODES: { value: PreviewMode; label: string }[] = [
  { value: 'chords', label: 'Chords' },
  { value: 'cl', label: 'C & L' },
  { value: 'clean', label: 'Clean L' },
  { value: 'lyrics', label: 'Lyrics' },
]

export default function PreviewPanel({ structure, mode, onModeChange }: Props) {
  if (structure.data.arrangement.length === 0) return null

  return (
    <div className="space-y-3">
      <div className="flex rounded-md border border-border overflow-hidden text-xs">
        {MODES.map((m) => (
          <button
            key={m.value}
            onClick={() => onModeChange(m.value)}
            className={cn(
              'flex-1 py-1.5 transition-colors',
              mode === m.value ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto">
        {mode === 'chords' && <ChordsView structure={structure} />}
        {mode === 'cl' && <ChordsAndLyricsView structure={structure} />}
        {mode === 'clean' && <CleanLyricsView structure={structure} />}
        {mode === 'lyrics' && <LyricsOnlyView structure={structure} />}
      </div>
    </div>
  )
}

function ChordsView({ structure }: { structure: MusicStructure }) {
  const lines = renderArrangement(structure).map((section, arrIndex) => {
    const barParts = section.bars.map(
      (bar) =>
        `${bar.tsLabel ? `${bar.tsLabel} ` : ''}${bar.chords
          .map((c) => c.padEnd(5))
          .join(' ')}`,
    )

    return (
      <div key={arrIndex} className="space-y-0.5">
        <p className="text-sm text-muted-foreground">{section.name}</p>
        <p className="font-mono text-base tracking-wide">
          {barParts.map((bar, i) => (
            <span key={i} className="inline-block whitespace-nowrap">
              {i === 0 ? '|| ' : ''}{bar}{i < barParts.length - 1 ? ' | ' : ' ||'}
            </span>
          ))}
        </p>
      </div>
    )
  })

  return <div className="space-y-3">{lines}</div>
}

function ChordsAndLyricsView({ structure }: { structure: MusicStructure }) {
  const sections = renderArrangement(structure)

  return (
    <div className="space-y-4">
      {sections.map((section, arrIndex) => (
        <div key={arrIndex} className="space-y-2">
          <p className="text-sm text-muted-foreground">{section.name}</p>
          {section.lyricLines.length === 0 && (
            <p className="text-sm text-muted-foreground italic">No lines yet</p>
          )}
          {section.lyricLines.map((line, i) => (
            <div key={i} className="space-y-0.5">
              <p className="font-mono text-sm text-primary font-medium tracking-wide">
                {line.linked
                  ? line.chords
                      .map((bar) => bar.map((c) => c.padEnd(5)).join(' '))
                      .join(' | ') + ' |'
                  : '(unlinked)'}
              </p>
              <p className="font-mono text-base">{line.text}</p>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

function CleanLyricsView({ structure }: { structure: MusicStructure }) {
  const sections = renderArrangement(structure)

  return (
    <div className="space-y-4">
      {sections.map((section, arrIndex) => (
        <div key={arrIndex} className="space-y-2">
          <p className="text-sm text-muted-foreground">{section.name}</p>
          {section.lyricLines.length === 0 && (
            <p className="text-sm text-muted-foreground italic">No lines yet</p>
          )}
          {section.lyricLines.map((_line, i) => {
            const source = structureSectionLyricLine(structure, section.sectionId, i)
            if (!source) return null
            const clean = renderCleanLyricLine(source, section.bars)
            return (
              <p key={i} className="font-mono text-base whitespace-nowrap">
                {clean.words.map((w, wi) => (
                  <span key={wi} className="inline-flex flex-col items-start mr-2 align-top">
                    <span className="text-sm text-primary font-semibold leading-none h-4">
                      {w.chordAbove ?? ''}
                    </span>
                    <span className="leading-tight">{w.word}</span>
                  </span>
                ))}
              </p>
            )
          })}
        </div>
      ))}
    </div>
  )
}

/** renderArrangement doesn't carry the raw LyricLine (link/anchorWordIndex)
 *  through to RenderedLyricLine, so look it up by section id + line index
 *  for "Clean L", the only mode that needs the anchor. */
function structureSectionLyricLine(structure: MusicStructure, sectionId: number, lineIndex: number) {
  const section = structure.data.sections.find((s) => s.id === sectionId)
  return section?.lyrics[lineIndex]
}

function LyricsOnlyView({ structure }: { structure: MusicStructure }) {
  const sections = renderLyricsOnly(structure)

  return (
    <div className="space-y-4">
      {sections.map((section, i) => (
        <div key={i} className="space-y-1">
          <p className="text-sm text-muted-foreground">{section.sectionName}</p>
          {section.lines.length === 0 && (
            <p className="text-sm text-muted-foreground italic">No lines yet</p>
          )}
          {section.lines.map((line, li) => (
            <p key={li} className="text-base">{line}</p>
          ))}
        </div>
      ))}
    </div>
  )
}
