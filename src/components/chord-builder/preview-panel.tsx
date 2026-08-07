import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Maximize2Icon, Minimize2Icon } from 'lucide-react'
import {
  MusicStructure,
  NotationStyle,
  PreviewMode,
  PREVIEW_MODES,
  getSectionLyricLine,
  renderArrangement,
  renderCleanLyricLine,
  renderLyricsOnly,
  withNotationStyle,
} from '@/lib/music'
import { useMediaQuery } from '@/hooks/use-media-query'
import { Button } from '@/components/ui/button'
import { EDITOR_SHELL } from '@/lib/constants'
import { cn } from '@/lib/utils'

export type { PreviewMode }

// Below Tailwind's `sm` breakpoint even the desktop two-space gap between
// chords reads as too wide on a phone; one space is plenty there. One-off
// query, not promoted to use-media-query.ts alongside useIsSplitLayout — see
// that file's CLAUDE.md.
const NARROW_QUERY = '(max-width: 639px)'

interface Props {
  structure: MusicStructure
  mode: PreviewMode
  onModeChange: (mode: PreviewMode) => void
  notationStyle: NotationStyle
}

function ModeContent({
  mode,
  structure,
  narrow,
  notationStyle,
}: {
  mode: PreviewMode
  structure: MusicStructure
  narrow: boolean
  notationStyle: NotationStyle
}) {
  return (
    <>
      {mode === 'chords' && (
        <ChordsView structure={structure} narrow={narrow} notationStyle={notationStyle} />
      )}
      {mode === 'cl' && (
        <ChordsAndLyricsView structure={structure} narrow={narrow} notationStyle={notationStyle} />
      )}
      {mode === 'clean' && <CleanLyricsView structure={structure} />}
      {mode === 'lyrics' && <LyricsOnlyView structure={structure} />}
    </>
  )
}

export default function PreviewPanel({ structure, mode, onModeChange, notationStyle }: Props) {
  const narrow = useMediaQuery(NARROW_QUERY)
  const [fullscreen, setFullscreen] = useState(false)

  if (structure.data.arrangement.length === 0) return null

  return (
    <>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="rack-segment flex-1 text-xs">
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
          <Button
            variant="ghost"
            size="icon-sm"
            title="Full screen"
            onClick={() => setFullscreen(true)}
          >
            <Maximize2Icon className="size-4" />
          </Button>
        </div>

        {/* The instrument display. `.readout` keeps its own contrast relationship
            rather than inheriting page chrome — see the --readout-* tokens. */}
        <div className="readout overflow-x-auto px-4 py-3.5">
          <ModeContent mode={mode} structure={structure} narrow={narrow} notationStyle={notationStyle} />
        </div>
      </div>

      {fullscreen &&
        createPortal(
          // Portalled straight to `document.body` rather than rendered in
          // place: this component lives inside the sticky/overflow-y-auto
          // preview column (see src/pages/editor-page.tsx), and a `fixed`
          // descendant of a `position: sticky` + `overflow` ancestor gets its
          // paint/hit-testing clipped to that ancestor in Chromium despite
          // `getBoundingClientRect` reporting full-viewport size — the portal
          // is what makes this overlay visible/clickable without needing to
          // be a route; see src/pages/CLAUDE.md's page-vs-overlay test.
          <div className="fixed inset-0 z-50 flex flex-col bg-background">
            <div className="rack-brushed border-b border-border bg-card pt-[var(--safe-top)]">
              <div className={cn(EDITOR_SHELL, 'flex items-center justify-between gap-2 py-3')}>
                <p className="rack-label text-[0.9375rem]">Preview</p>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="Exit full screen"
                  onClick={() => setFullscreen(false)}
                >
                  <Minimize2Icon className="size-4" />
                </Button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              <div className={cn(EDITOR_SHELL, 'py-4')}>
                <div className="readout overflow-x-auto px-4 py-3.5">
                  <ModeContent mode={mode} structure={structure} narrow={narrow} notationStyle={notationStyle} />
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

function ChordsView({
  structure,
  narrow,
  notationStyle,
}: {
  structure: MusicStructure
  narrow: boolean
  notationStyle: NotationStyle
}) {
  const sep = narrow ? ' ' : '  '
  const lines = renderArrangement(structure).map((section, arrIndex) => {
    const barParts = section.bars.map(
      (bar) =>
        `${bar.tsLabel ? `${bar.tsLabel} ` : ''}${withNotationStyle(bar.chords, notationStyle).join(sep)}`,
    )

    return (
      <div key={arrIndex} className="space-y-0.5">
        <p className="rack-label text-[0.6875rem] text-readout-dim">{section.name}</p>
        {/* `whitespace-pre`, not `nowrap`: nowrap still collapses a literal
            run of two spaces down to one on render, which would silently
            undo the `sep` above. The bar rules are dimmed so the degrees
            carry the line. */}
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

function ChordsAndLyricsView({
  structure,
  narrow,
  notationStyle,
}: {
  structure: MusicStructure
  narrow: boolean
  notationStyle: NotationStyle
}) {
  const sep = narrow ? ' ' : '  '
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
                    .map((bar) => withNotationStyle(bar, notationStyle).join(sep))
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
