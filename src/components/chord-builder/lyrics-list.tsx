import type { Section } from '@/lib/music'
import type { SectionActions } from '@/hooks/use-song-actions'
import LyricsSectionCard from '@/components/chord-builder/lyrics-section-card'

interface Props {
  sections: Section[]
  musicKey: string
  actions: SectionActions
  onAddSection: () => void
  onGoToEdit: () => void
}

/** Lyrics-first authoring view: one card per section (same order as Edit),
 *  each holding its own reorderable list of lyric lines. */
export default function LyricsList({ sections, musicKey, actions, onAddSection, onGoToEdit }: Props) {
  if (sections.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
        <p className="text-muted-foreground">No sections yet.</p>
        <button
          onClick={onAddSection}
          className="text-sm px-4 py-2 rounded-md border border-border hover:bg-muted transition-colors"
        >
          + Add first section
        </button>
        <button
          onClick={onGoToEdit}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          Go to Edit
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {sections.map((section) => (
        <LyricsSectionCard key={section.id} section={section} musicKey={musicKey} actions={actions} />
      ))}
      <button
        onClick={onAddSection}
        className="w-full text-sm px-4 py-2 rounded-md border border-dashed border-border hover:bg-muted transition-colors text-muted-foreground"
      >
        + Add section
      </button>
    </div>
  )
}
