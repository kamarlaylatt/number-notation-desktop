import { Section } from '@/lib/music'

interface Props {
  arrangement: number[]
  sectionById: Record<number, Section>
  onRemove: (index: number) => void
}

export default function ArrangementStrip({ arrangement, sectionById, onRemove }: Props) {
  return (
    <div className="border rounded-lg overflow-visible">
      <div className="flex flex-col gap-1.5 px-4 py-3">
        <span className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
          Play order
        </span>
        <div className="flex items-center gap-2 flex-wrap min-h-[24px]">
        {arrangement.length === 0 ? (
          <span className="text-sm text-muted-foreground italic">
            Click &quot;+ Arrange&quot; on a section to add it here
          </span>
        ) : (
          arrangement.map((sectionId, index) => {
            const section = sectionById[sectionId]
            return (
              <button
                key={index}
                onClick={() => onRemove(index)}
                title="Click to remove"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-sm font-medium bg-secondary text-secondary-foreground hover:bg-destructive hover:text-destructive-foreground transition-colors"
              >
                {section?.name ?? `#${sectionId}`}
                <span className="opacity-50 text-xs">×</span>
              </button>
            )
          })
        )}
        </div>
      </div>
    </div>
  )
}
