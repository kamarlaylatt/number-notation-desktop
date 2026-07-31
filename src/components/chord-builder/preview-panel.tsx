import {
  MusicStructure,
  PreviewMode,
  PREVIEW_MODES,
  getSectionLyricLine,
  renderArrangement,
  renderCleanLyricLine,
  renderLyricsOnly,
} from '@/lib/music'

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
      <div className="rack-segment text-xs">
        {PREVIEW_MODES.map((m) => (
          <button
            key={m.value}
            onClick={() => onModeChange(m.value)}
            aria-pressed={mode === m.value}
            className="py-1.5"
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* The instrument display. `.readout` keeps its own contrast relationship
          rather than inheriting page chrome — see the --readout-* tokens. */}
      <div className="readout overflow-x-auto px-4 py-3.5">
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
        <p className="rack-label text-[0.6875rem] text-readout-dim">{section.name}</p>
        {/* `whitespace-pre`, not `nowrap`: nowrap collapses runs of spaces, which
            silently discarded the padEnd(5) column padding applied above. The
            bar rules are dimmed so the degrees carry the line. */}
        <p className="font-chart text-base tracking-wide">
          {barParts.map((bar, i) => (
            <span key={i} className="inline-block whitespace-pre">
              {i === 0 && <span className="text-readout-dim">{'|| '}</span>}
              {bar}
              <span className="text-readout-dim">{i < barParts.length - 1 ? ' | ' : ' ||'}</span>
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
          <p className="rack-label text-[0.6875rem] text-readout-dim">{section.name}</p>
          {section.lyricLines.map((line, i) => (
            <div key={i} className="space-y-0.5">
              {line.linked && (
                <p className="font-chart text-sm text-primary font-medium tracking-wide whitespace-pre">
                  {line.chords
                    .map((bar) => bar.map((c) => c.padEnd(5)).join(' '))
                    .join(' | ') + ' |'}
                </p>
              )}
              {/* Same face as the chord line above it — the alignment is the point. */}
              <p className="font-chart text-base">{line.text}</p>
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
          <p className="rack-label text-[0.6875rem] text-readout-dim">{section.name}</p>
          {section.lyricLines.map((_line, i) => {
            const source = getSectionLyricLine(structure, section.sectionId, i)
            if (!source) return null
            const clean = renderCleanLyricLine(source, section.bars)
            return (
              // `nowrap` here keeps a word and its stacked chords together; it
              // is not doing column padding, so it stays.
              <p key={i} className="font-chart text-base whitespace-nowrap">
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
          <p className="rack-label text-[0.6875rem] text-readout-dim">{section.sectionName}</p>
          {section.lines.map((line, li) => (
            <p key={li} className="text-base">{line}</p>
          ))}
        </div>
      ))}
    </div>
  )
}
