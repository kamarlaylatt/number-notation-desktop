import { gzipSync, gunzipSync, strToU8, strFromU8 } from "fflate";
import {
  DEGREES,
  KEY_OPTIONS,
  QUALITIES,
  UNLINKED_WORD_INDEX,
  type Accidental,
  type Bar,
  type Chord,
  type LyricLine,
  type MusicStructure,
  type NoteWrap,
  type Quality,
  type Section,
} from "@/lib/music";
import {
  DEFAULT_TEMPO,
  MAX_LYRIC_LINE_LENGTH,
  MAX_SONG_FILE_BYTES,
  MAX_STYLE_LENGTH,
  MAX_TITLE_LENGTH,
  TEMPO_MAX,
  TEMPO_MIN,
} from "@/lib/constants";

/** Self-contained on-disk song file. Opening one fully restores the draft. */
export interface SongFile {
  format: "number-notation-song";
  version: 1;
  title: string;
  tempo: number;
  style: string;
  structure: MusicStructure;
}

const FORMAT = "number-notation-song";

export function serializeSongFile(
  title: string,
  tempo: number,
  style: string,
  structure: MusicStructure
): string {
  const file: SongFile = {
    format: FORMAT,
    version: 1,
    title,
    tempo,
    style,
    structure,
  };
  return JSON.stringify(file, null, 2);
}

function isTimeSignature(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((n) => Number.isInteger(n) && n > 0)
  );
}

/** Keep valid chord fields, dropping unknown accidentals/qualities so the
 *  renderer never sees values outside its lookup tables. */
function sanitizeChord(value: unknown): Chord {
  const raw = (value ?? {}) as Partial<Chord>;
  const note = DEGREES.includes(raw.note as never) ? (raw.note as Chord["note"]) : "-";
  const chord: Chord = { note };
  if (raw.accidental === "#" || raw.accidental === "b") {
    chord.accidental = raw.accidental as Accidental;
  }
  if (QUALITIES.includes(raw.quality as never)) {
    chord.quality = raw.quality as Quality;
  }
  return chord;
}

function isSection(value: unknown): value is Section {
  if (!value || typeof value !== "object") return false;
  const s = value as Section;
  return (
    typeof s.id === "number" &&
    typeof s.name === "string" &&
    Array.isArray(s.bars) &&
    s.bars.every(
      (bar) =>
        !!bar &&
        typeof bar === "object" &&
        isTimeSignature(bar.timeSignature) &&
        Array.isArray(bar.notes)
    )
  );
}

function isMusicStructure(value: unknown): value is MusicStructure {
  if (!value || typeof value !== "object") return false;
  const data = (value as MusicStructure).data;
  return (
    !!data &&
    typeof data === "object" &&
    Array.isArray(data.sections) &&
    Array.isArray(data.arrangement) &&
    data.sections.every(isSection)
  );
}

/** Keep only bar ids present in barIds, dropping the whole link if none remain. */
function sanitizeLyricLink(value: unknown, barIds: Set<number>): number[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const link = value.filter((id): id is number => typeof id === "number" && barIds.has(id));
  return link.length ? link : undefined;
}

/** Keep only entries whose chord index is a non-negative integer and whose
 *  word index is either a non-negative integer or the UNLINKED_WORD_INDEX
 *  sentinel (an explicitly hidden chord); drop the map entirely if nothing
 *  survives. */
function sanitizeChordWordIndices(value: unknown): Record<number, number> | undefined {
  if (!value || typeof value !== "object") return undefined;
  const result: Record<number, number> = {};
  for (const [key, wordIndex] of Object.entries(value as Record<string, unknown>)) {
    const chordIndex = Number(key);
    if (
      Number.isInteger(chordIndex) &&
      chordIndex >= 0 &&
      typeof wordIndex === "number" &&
      Number.isInteger(wordIndex) &&
      (wordIndex >= 0 || wordIndex === UNLINKED_WORD_INDEX)
    ) {
      result[chordIndex] = wordIndex;
    }
  }
  return Object.keys(result).length ? result : undefined;
}

function sanitizeLyricLine(value: unknown, barIds: Set<number>): LyricLine | null {
  if (!value || typeof value !== "object") return null;
  const l = value as Partial<LyricLine>;
  if (typeof l.id !== "number" || typeof l.text !== "string") return null;
  const line: LyricLine = { id: l.id, text: l.text.slice(0, MAX_LYRIC_LINE_LENGTH) };
  const link = sanitizeLyricLink(l.link, barIds);
  if (link) {
    line.link = link;
    const chordWordIndices = sanitizeChordWordIndices(l.chordWordIndices);
    if (chordWordIndices) line.chordWordIndices = chordWordIndices;
  }
  return line;
}

/** Clamp scalar fields to known-good values without rejecting the file.
 *  Bars without a valid/unique id (pre-lyrics files) are re-indexed 1..N in
 *  array order — safe because such files have no lyric links to preserve.
 *  Exported so the persisted editor draft (which bypasses parseSongFile) can
 *  be normalized on rehydration too — see store/editor-store.ts. */
export function normalizeStructure(structure: MusicStructure): MusicStructure {
  const { data } = structure;
  const sections: Section[] = data.sections.map((s) => {
    const rawBars = s.bars as (Partial<Bar> | undefined)[];
    const ids = rawBars.map((bar) => bar?.id);
    const idsValid =
      ids.every((id): id is number => typeof id === "number") && new Set(ids).size === ids.length;
    const bars: Bar[] = rawBars.map((bar, i): Bar => ({
      id: idsValid ? (ids[i] as number) : i + 1,
      timeSignature: bar?.timeSignature as [number, number],
      notes: (bar?.notes ?? []).map(
        (n): NoteWrap => ({ chord: sanitizeChord((n as NoteWrap)?.chord) })
      ),
    }));
    const barIds = new Set(bars.map((b) => b.id));
    const lyrics: LyricLine[] = Array.isArray((s as Partial<Section>).lyrics)
      ? ((s as Partial<Section>).lyrics as unknown[])
          .map((line) => sanitizeLyricLine(line, barIds))
          .filter((line): line is LyricLine => line !== null)
      : [];
    return { id: s.id, name: s.name.slice(0, MAX_TITLE_LENGTH), bars, lyrics };
  });
  const sectionIds = new Set(sections.map((s) => s.id));
  return {
    version: structure.version,
    data: {
      key: KEY_OPTIONS.includes(data.key as never) ? data.key : "C",
      defaultTimeSig: isTimeSignature(data.defaultTimeSig) ? data.defaultTimeSig : [4, 4],
      arrangement: data.arrangement.filter(
        (id) => typeof id === "number" && sectionIds.has(id)
      ),
      sections,
    },
  };
}

function normalizeTempo(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_TEMPO;
  return Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, Math.round(value)));
}

/**
 * Parse a song file. Accepts both the wrapped {@link SongFile} format and a
 * bare {@link MusicStructure} (older exports / other software), throwing a
 * clear error when the payload is neither. Scalar fields (title, tempo, key,
 * time signatures, chords) are normalized rather than rejected.
 */
export function parseSongFile(text: string): {
  title: string;
  tempo: number;
  style: string;
  structure: MusicStructure;
} {
  if (text.length > MAX_SONG_FILE_BYTES) {
    throw new Error("Song file is too large.");
  }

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
      title: typeof obj.title === "string" ? obj.title.slice(0, MAX_TITLE_LENGTH) : "",
      tempo: normalizeTempo(obj.tempo),
      style: typeof obj.style === "string" ? obj.style.slice(0, MAX_STYLE_LENGTH) : "",
      structure: normalizeStructure(obj.structure),
    };
  }

  // Backward compatibility: a bare MusicStructure
  if (isMusicStructure(parsed)) {
    return { title: "", tempo: DEFAULT_TEMPO, style: "", structure: normalizeStructure(parsed) };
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

/**
 * Encode a song into the on-disk `.sn` format: the JSON produced by
 * {@link serializeSongFile}, gzip-compressed. The result is binary, so the
 * file is not human-readable in a text editor (obfuscation, not encryption).
 */
export function encodeSongFile(
  title: string,
  tempo: number,
  style: string,
  structure: MusicStructure
): Uint8Array {
  return gzipSync(strToU8(serializeSongFile(title, tempo, style, structure)));
}

/**
 * Decode on-disk song bytes back into a validated song. Handles both the
 * gzip-compressed `.sn` format and legacy uncompressed `.json` files —
 * detected by the gzip magic bytes rather than the extension, so a file with
 * any name round-trips correctly.
 */
export function decodeSongFile(bytes: Uint8Array): {
  title: string;
  tempo: number;
  style: string;
  structure: MusicStructure;
} {
  if (bytes.length > MAX_SONG_FILE_BYTES) {
    throw new Error("Song file is too large.");
  }
  const isGzip = bytes.length > 1 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  const text = strFromU8(isGzip ? gunzipSync(bytes) : bytes);
  return parseSongFile(text);
}
