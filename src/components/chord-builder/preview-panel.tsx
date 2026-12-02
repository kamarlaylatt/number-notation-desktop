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
import { type PreviewFontSize } from '@/hooks/use-preview-font-size'
import { Button } from '@/components/ui/button'
import BarSeparator from './bar-separator'
import PreviewScrollControls from './preview-scroll-controls'
import { EDITOR_SHELL } from '@/lib/constants'
import { cn } from '@/lib/utils'

export type { PreviewMode }

// Below Tailwind's `sm` breakpoint even the desktop two-space gap between
// chords reads as too wide on a phone; one space is plenty there. One-off
// query, not promoted to use-media-query.ts alongside useIsSplitLayout — see
// that file's CLAUDE.md.
const NARROW_QUERY = '(max-width: 639px)'

/** `main` is the primary chord/lyric line's size; `secondary` is one step
 *  down, for content that already reads as smaller than the main line at the
 *  base size (C & L's linked-chords line above each lyric, Clean L's chord
 *  tags) — scaling it by the same preference keeps that size relationship
 *  intact rather than letting the secondary line catch up to (or overtake)
 *  the main one. `tagHeight` keeps Clean L's fixed-height chord-tag row tall
 *  enough not to clip `secondary` text as it grows. `lineGap`/`rowGap` scale
 *  the vertical space *between* lines within a section (chord row above a
 *  lyric line, consecutive Clean L/Lyrics lines, a Chords bar row wrapping
 *  onto a second visual line) — fixed spacing there reads as increasingly
 *  cramped as the text itself grows, since the gap doesn't grow with it. */
const FONT_SIZE_CLASSES: Record<
  PreviewFontSize,
  { main: string; secondary: string; tagHeight: string; lineGap: string; rowGap: string }
> = {
  base: { main: 'text-base', secondary: 'text-sm', tagHeight: 'h-4', lineGap: 'space-y-1', rowGap: 'gap-y-1' },
  lg: { main: 'text-lg', secondary: 'text-base', tagHeight: 'h-5', lineGap: 'space-y-1.5', rowGap: 'gap-y-1.5' },
  xl: { main: 'text-xl', secondary: 'text-lg', tagHeight: 'h-6', lineGap: 'space-y-2', rowGap: 'gap-y-2' },
  '2xl': { main: 'text-2xl', secondary: 'text-xl', tagHeight: 'h-7', lineGap: 'space-y-2.5', rowGap: 'gap-y-2.5' },
}

interface Props {
  structure: MusicStructure
  mode: PreviewMode
  onModeChange: (mode: PreviewMode) => void
  notationStyle: NotationStyle
  fontSize: PreviewFontSize
}

function ModeContent({
  mode,
  structure,
  narrow,
  notationStyle,
  fontSize,
}: {
  mode: PreviewMode
  structure: MusicStructure
  narrow: boolean
  notationStyle: NotationStyle
  fontSize: PreviewFontSize
}) {
  return (
    <>
      {mode === 'chords' && (
        <ChordsView structure={structure} narrow={narrow} notationStyle={notationStyle} fontSize={fontSize} />
      )}
      {mode === 'cl' && (
        <ChordsAndLyricsView
          structure={structure}
          narrow={narrow}
          notationStyle={notationStyle}
          fontSize={fontSize}
        />
      )}
      {mode === 'clean' && <CleanLyricsView structure={structure} fontSize={fontSize} />}
      {mode === 'lyrics' && <LyricsOnlyView structure={structure} fontSize={fontSize} />}
    </>
  )
}

export default function PreviewPanel({ structure, mode, onModeChange, notationStyle, fontSize }: Props) {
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
          {/* `mr-4` keeps the key clear of the split layout's preview-column
              scrollbar, which overlays the last ~15px of the column and would
              otherwise eat part of this button's hit area. `icon-lg` gives it
              a bigger target than the surrounding 28px icon keys. */}
          <Button
            variant="ghost"
            size="icon-lg"
            title="Full screen"
            onClick={() => setFullscreen(true)}
            className="mr-4"
          >
            <Maximize2Icon className="size-5" />
          </Button>
        </div>

        {/* The instrument display. `.readout` keeps its own contrast relationship
            rather than inheriting page chrome — see the --readout-* tokens. */}
        <div className="readout overflow-x-auto px-4 py-3.5">
          <ModeContent
            mode={mode}
            structure={structure}
            narrow={narrow}
            notationStyle={notationStyle}
            fontSize={fontSize}
          />
        </div>

        <PreviewScrollControls />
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
                  <ModeContent
                    mode={mode}
                    structure={structure}
                    narrow={narrow}
                    notationStyle={notationStyle}
                    fontSize={fontSize}
                  />
                </div>

                <PreviewScrollControls />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

/** Renders one bar's time-sig label (if any) plus its chords/rests, each
 *  chord/rest as its own colored span — `text-primary` for a sounding chord,
 *  `text-readout-dim` for a rest. Color is decided from the *raw* `chords[i]`
 *  sentinel (`'-'`), before `withNotationStyle` maps it to `'-'`/`'/'` for
 *  display, since the display-mapped value can't be checked by style-agnostic
 *  equality (see `src/lib/CLAUDE.md`). */
function ChordTokens({
  chords,
  notationStyle,
  narrow,
  tsLabel,
}: {
  chords: string[]
  notationStyle: NotationStyle
  narrow: boolean
  tsLabel?: string | null
}) {
  const display = withNotationStyle(chords, notationStyle)
  return (
    <span className={cn('inline-flex items-baseline', narrow ? 'gap-1' : 'gap-2')}>
      {tsLabel && <span className="text-readout-dim">{tsLabel}</span>}
      {display.map((tok, i) => (
        <span key={i} className={chords[i] === '-' ? 'text-readout-dim' : 'text-primary'}>
          {tok}
        </span>
      ))}
    </span>
  )
}

function ChordsView({
  structure,
  narrow,
  notationStyle,
  fontSize,
}: {
  structure: MusicStructure
  narrow: boolean
  notationStyle: NotationStyle
  fontSize: PreviewFontSize
}) {
  const sections = renderArrangement(structure)
  const sizes = FONT_SIZE_CLASSES[fontSize]

  return (
    <div className="space-y-3">
      {sections.map((section, arrIndex) => (
        <div key={arrIndex} className={sizes.lineGap}>
          <p className="rack-label text-[0.6875rem] text-readout-dim">{section.name}</p>
          {/* Each bar (chords + trailing separator) is one `inline-flex
              whitespace-nowrap` unit — the flex-row analogue of the old
              `inline-block whitespace-pre` span — so wrapping only ever
              happens between bars, never inside one. `rowGap` (a row-gap, via
              `gap-y-*`) is for when bars wrap onto a second visual line —
              `flex-wrap` alone leaves consecutive wrapped lines flush against
              each other. */}
          <div
            className={cn(
              'font-chart tracking-wide flex flex-wrap items-stretch',
              sizes.main,
              sizes.rowGap,
            )}
          >
            {section.bars.map((bar, i) => (
              <span key={i} className="inline-flex items-stretch whitespace-nowrap">
                {i === 0 && <BarSeparator variant="double" />}
                <ChordTokens
                  chords={bar.chords}
                  notationStyle={notationStyle}
                  narrow={narrow}
                  tsLabel={bar.tsLabel}
                />
                <BarSeparator variant={i === section.bars.length - 1 ? 'double' : 'single'} />
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function ChordsAndLyricsView({
  structure,
  narrow,
  notationStyle,
  fontSize,
}: {
  structure: MusicStructure
  narrow: boolean
  notationStyle: NotationStyle
  fontSize: PreviewFontSize
}) {
  const sections = renderArrangement(structure)
  const sizes = FONT_SIZE_CLASSES[fontSize]

  return (
    <div className="space-y-4">
      {sections.map((section, arrIndex) => (
        <div key={arrIndex} className={sizes.lineGap}>
          <p className="rack-label text-[0.6875rem] text-readout-dim">{section.name}</p>
          {section.lyricLines.map((line, i) => (
            <div key={i} className={sizes.lineGap}>
              {line.linked && (
                <div
                  className={cn(
                    'font-chart font-medium tracking-wide flex flex-wrap items-stretch',
                    sizes.secondary,
                    sizes.rowGap,
                  )}
                >
                  {line.chords.map((bar, bi) => (
                    <span key={bi} className="inline-flex items-stretch whitespace-nowrap">
                      <ChordTokens chords={bar} notationStyle={notationStyle} narrow={narrow} />
                      <BarSeparator variant="single" />
                    </span>
                  ))}
                </div>
              )}
              {/* Same face as the chord line above it — the alignment is the point. */}
              <p className={cn('font-chart', sizes.main)}>{line.text}</p>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

function CleanLyricsView({
  structure,
  fontSize,
}: {
  structure: MusicStructure
  fontSize: PreviewFontSize
}) {
  const sections = renderArrangement(structure)
  const sizes = FONT_SIZE_CLASSES[fontSize]

  return (
    <div className="space-y-4">
      {sections.map((section, arrIndex) => (
        <div key={arrIndex} className={sizes.lineGap}>
          <p className="rack-label text-[0.6875rem] text-readout-dim">{section.name}</p>
          {section.lyricLines.map((_line, i) => {
            const source = getSectionLyricLine(structure, section.sectionId, i)
            if (!source) return null
            const clean = renderCleanLyricLine(source, section.bars)
            return (
              // `nowrap` here keeps a word and its stacked chords together; it
              // is not doing column padding, so it stays.
              <p key={i} className={cn('font-chart whitespace-nowrap', sizes.main)}>
                {clean.words.map((w, wi) => (
                  <span key={wi} className="inline-flex flex-col items-start mr-2 align-top">
                    <span
                      className={cn(
                        'text-primary font-semibold leading-none',
                        sizes.secondary,
                        sizes.tagHeight,
                      )}
                    >
                      {w.chordsAbove.join(' ')}
                    </span>
                    <span className="leading-tight">{w.word}</span>
                  </span>
                ))}
                {clean.trailingChords.length > 0 && (
                  <span className="inline-flex flex-col items-start align-top">
                    <span
                      className={cn(
                        'text-primary font-semibold leading-none',
                        sizes.secondary,
                        sizes.tagHeight,
                      )}
                    >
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

function LyricsOnlyView({
  structure,
  fontSize,
}: {
  structure: MusicStructure
  fontSize: PreviewFontSize
}) {
  const sections = renderLyricsOnly(structure)
  const sizes = FONT_SIZE_CLASSES[fontSize]

  return (
    <div className="space-y-4">
      {sections.map((section, i) => (
        <div key={i} className={sizes.lineGap}>
          <p className="rack-label text-[0.6875rem] text-readout-dim">{section.sectionName}</p>
          {section.lines.map((line, li) => (
            <p key={li} className={sizes.main}>{line}</p>
          ))}
        </div>
      ))}
    </div>
  )
}
