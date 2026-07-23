import { useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { type Bar, type LyricLine, lyricWords } from '@/lib/music'
import BarLinkPicker from '@/components/chord-builder/bar-link-picker'
import { cn } from '@/lib/utils'

interface Props {
  line: LyricLine
  bars: Bar[]
  musicKey: string
  onUpdateText: (text: string) => void
  onRemove: () => void
  onLink: (link: number[]) => void
  onUnlink: () => void
  onSetChordWord: (chordIndex: number, wordIndex: number) => void
  onClearChordWord: (chordIndex: number) => void
}

export default function LyricLineRow({
  line,
  bars,
  musicKey,
  onUpdateText,
  onRemove,
  onLink,
  onUnlink,
  onSetChordWord,
  onClearChordWord,
}: Props) {
  const [editing, setEditing] = useState(false)
  const [textVal, setTextVal] = useState(line.text)
  const [pickerOpen, setPickerOpen] = useState(false)

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: String(line.id),
  })

  const dragStyle = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  function startEditing() {
    setTextVal(line.text)
    setEditing(true)
  }

  function commitText() {
    setEditing(false)
    onUpdateText(textVal)
  }

  const linked = (line.link?.length ?? 0) > 0

  return (
    <div ref={setNodeRef} style={dragStyle} className="rounded-md hover:bg-muted/50 transition-colors">
      <div className="flex items-start gap-2 px-1 py-1.5">
        <button
          {...attributes}
          {...listeners}
          title="Drag to reorder"
          className="-m-1.5 mt-0.5 p-1.5 text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-grab active:cursor-grabbing"
          style={{ touchAction: 'none' }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="9" cy="6" r="1" /><circle cx="15" cy="6" r="1" />
            <circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" />
            <circle cx="9" cy="18" r="1" /><circle cx="15" cy="18" r="1" />
          </svg>
        </button>

        <div className="flex-1 min-w-0">
          <button
            onClick={() => setPickerOpen((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border transition-colors mb-1',
              linked
                ? 'border-primary/40 bg-primary/10 text-primary'
                : 'border-dashed border-border text-muted-foreground hover:text-primary hover:border-primary/60'
            )}
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            {linked ? `Linked to ${line.link!.length} bar${line.link!.length === 1 ? '' : 's'}` : 'Link bars'}
          </button>

          {pickerOpen && (
            <BarLinkPicker
              bars={bars}
              musicKey={musicKey}
              link={line.link}
              chordWordIndices={line.chordWordIndices}
              lineWords={lyricWords(line.text)}
              onLink={onLink}
              onUnlink={onUnlink}
              onSetChordWord={onSetChordWord}
              onClearChordWord={onClearChordWord}
            />
          )}

          {editing ? (
            <input
              autoFocus
              value={textVal}
              onChange={(e) => setTextVal(e.target.value)}
              onBlur={commitText}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitText()
                if (e.key === 'Escape') {
                  setEditing(false)
                  setTextVal(line.text)
                }
              }}
              className="w-full text-base bg-transparent border-b border-foreground outline-none"
            />
          ) : (
            <div
              onClick={startEditing}
              className="text-base cursor-text min-h-[1.5em]"
            >
              {line.text || <span className="text-muted-foreground">Type a line…</span>}
            </div>
          )}
        </div>

        <button
          onClick={onRemove}
          className="p-1.5 rounded hover:bg-destructive/10 transition-colors text-destructive shrink-0"
          title="Remove line"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            <path d="M10 11v6" /><path d="M14 11v6" />
            <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
          </svg>
        </button>
      </div>
    </div>
  )
}
