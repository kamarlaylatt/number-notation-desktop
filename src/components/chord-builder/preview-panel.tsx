import { MusicStructure, renderChord, sameTimeSig } from '@/lib/music'

interface Props {
  structure: MusicStructure
}

export default function PreviewPanel({ structure }: Props) {
  const { key, arrangement, sections } = structure.data
  const defaultTimeSig: [number, number] = structure.data.defaultTimeSig ?? [4, 4]

  if (arrangement.length === 0) return null

  const sectionById = Object.fromEntries(sections.map(s => [s.id, s]))

  const lines = arrangement.map((sectionId, arrIndex) => {
    const section = sectionById[sectionId]
    if (!section) return null

    let prevTs: [number, number] = defaultTimeSig
    const barParts: string[] = []

    for (const bar of section.bars) {
      const ts = bar.timeSignature
      const tsLabel = !prevTs || !sameTimeSig(prevTs, ts) ? `(${ts[0]}/${ts[1]}) ` : ''
      const chords = bar.notes.map(n => renderChord(n.chord, key).padEnd(5))
      barParts.push(`${tsLabel}${chords.join(' ')}`)
      prevTs = ts
    }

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
