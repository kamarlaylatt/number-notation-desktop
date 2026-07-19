import type { Section } from '@/lib/music'
import type { SectionActions } from '@/hooks/use-song-actions'
import LyricsSectionCard from '@/components/chord-builder/lyrics-section-card'

interface Props {
  sections: Section[]
  actions: SectionActions
  onGoToEdit: () => void
}

/** Lyrics-first authoring view: one card per section (same order as Edit),
 *  each holding its own reorderable list of lyric lines. */
export default function LyricsList({ sections, actions, onGoToEdit }: Props) {
  if (sections.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
        <p className="text-muted-foreground">No sections yet.</p>
        <button
          onClick={onGoToEdit}
          className="text-sm px-4 py-2 rounded-md border border-border hover:bg-muted transition-colors"
        >
          Go to Edit
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {sections.map((section) => (
        <LyricsSectionCard key={section.id} section={section} actions={actions} />
      ))}
    </div>
  )
}
