import { MusicStructure, renderArrangement } from '@/lib/music'

interface Props {
  structure: MusicStructure
}

export default function PreviewPanel({ structure }: Props) {
  if (structure.data.arrangement.length === 0) return null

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

  return (
    <div className="space-y-3 overflow-x-auto">{lines}</div>
  )
}
