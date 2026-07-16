import type { MusicStructure } from "@/lib/music";

// Musical keys — must match the `key` enum in the backend Prisma schema.
export const SONG_KEYS = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;

export type SongKey = (typeof SONG_KEYS)[number];

/** A song as returned by the backend. */
export interface Song {
  id: string;
  userId: string;
  title: string;
  key: SongKey;
  tempo: number;
  style: string;
  notes: MusicStructure | null;
  createdAt: string;
  updatedAt: string;
}

/** The editable shape sent to the backend on create/update. */
export interface SongDraft {
  title: string;
  key: SongKey;
  tempo: number;
  style: string;
  notes?: MusicStructure | null;
}
