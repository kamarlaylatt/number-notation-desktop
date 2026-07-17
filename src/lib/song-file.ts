import type { MusicStructure } from "@/lib/music";

/** Self-contained on-disk song file. Opening one fully restores the draft. */
export interface SongFile {
  format: "number-notation-song";
  version: 1;
  title: string;
  tempo: number;
  structure: MusicStructure;
}

const FORMAT = "number-notation-song";
const DEFAULT_TEMPO = 120;

export function serializeSongFile(
  title: string,
  tempo: number,
  structure: MusicStructure
): string {
  const file: SongFile = {
    format: FORMAT,
    version: 1,
    title,
    tempo,
    structure,
  };
  return JSON.stringify(file, null, 2);
}

function isMusicStructure(value: unknown): value is MusicStructure {
  if (!value || typeof value !== "object") return false;
  const data = (value as MusicStructure).data;
  return (
    !!data &&
    typeof data === "object" &&
    Array.isArray(data.sections) &&
    Array.isArray(data.arrangement)
  );
}

/**
 * Parse a song file. Accepts both the wrapped {@link SongFile} format and a
 * bare {@link MusicStructure} (older exports / other software), throwing a
 * clear error when the payload is neither.
 */
export function parseSongFile(text: string): {
  title: string;
  tempo: number;
  structure: MusicStructure;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("File is not valid JSON.");
  }

  const obj = parsed as Partial<SongFile> & { data?: unknown };

  // Wrapped SongFile format
  if (obj && obj.format === FORMAT) {
    if (!isMusicStructure(obj.structure)) {
      throw new Error("Song file is missing a valid structure.");
    }
    return {
      title: typeof obj.title === "string" ? obj.title : "",
      tempo: typeof obj.tempo === "number" ? obj.tempo : DEFAULT_TEMPO,
      structure: obj.structure,
    };
  }

  // Backward compatibility: a bare MusicStructure
  if (isMusicStructure(parsed)) {
    return { title: "", tempo: DEFAULT_TEMPO, structure: parsed };
  }

  throw new Error("Unrecognized song file format.");
}

/**
 * The next free section id for a structure, so sections added after opening a
 * file don't collide with existing ones.
 */
export function nextIdFor(structure: MusicStructure): number {
  const ids = structure.data.sections.map((s) => s.id);
  return ids.length ? Math.max(...ids) + 1 : 1;
}
