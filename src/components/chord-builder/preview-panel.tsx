import {
  MusicStructure,
  PreviewMode,
  PREVIEW_MODES,
  getSectionLyricLine,
  renderArrangement,
  renderCleanLyricLine,
  renderLyricsOnly,
} from '@/lib/music'
import { cn } from '@/lib/utils'

export type { PreviewMode }

interface Props {
  structure: MusicStructure
  mode: PreviewMode
  onModeChange: (mode: PreviewMode) => void
}

export default function PreviewPanel({ structure, mode, onModeChange }: Props) {
  if (structure.data.arrangement.length === 0) return null

  return (
    <div className="space-y-3">
      <div className="flex rounded-md border border-border overflow-hidden text-xs">
        {PREVIEW_MODES.map((m) => (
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
              {line.linked && (
                <p className="font-mono text-sm text-primary font-medium tracking-wide">
                  {line.chords
                    .map((bar) => bar.map((c) => c.padEnd(5)).join(' '))
                    .join(' | ') + ' |'}
                </p>
              )}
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
            const source = getSectionLyricLine(structure, section.sectionId, i)
            if (!source) return null
            const clean = renderCleanLyricLine(source, section.bars)
            return (
              <p key={i} className="font-mono text-base whitespace-nowrap">
                {clean.words.map((w, wi) => (
                  <span key={wi} className="inline-flex flex-col items-start mr-2 align-top">
                    <span className="text-sm text-primary font-semibold leading-none h-4">
                      {w.chordsAbove.join(' ')}
                    </span>
                    <span className="leading-tight">{w.word}</span>
                  </span>
                ))}
                {clean.trailingChords.length > 0 && (
                  <span className="inline-flex flex-col items-start align-top">
                    <span className="text-sm text-primary font-semibold leading-none h-4">
                      {clean.trailingChords.join(' ')}
                    </span>
                  </span>
                )}
              </p>
            )
          })}
        </div>
      ))}
    </div>
  )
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
