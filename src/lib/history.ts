import { type MusicStructure } from "@/lib/music";

/**
 * The undoable slice of the draft. Deliberately *not* the whole store:
 * `nextSectionId` is excluded so section ids stay monotonic across an undo
 * (ids are stable identities that lyric links reference and must never be
 * reused — see the root CLAUDE.md), and `currentFilePath`/`savedSnapshot` are
 * excluded because which file the draft belongs to isn't an edit.
 *
 * These four fields are exactly `serializeSongFile`'s arguments, which is what
 * makes `isDirty` recompute correctly after an undo for free.
 */
export interface SongSnapshot {
  title: string;
  tempo: number;
  style: string;
  structure: MusicStructure;
}

/**
 * How many steps back the user can go. Snapshots hold *references* to
 * `MusicStructure` rather than deep clones, and every mutation in
 * `use-song-actions.ts` rebuilds only the path it touches, so the unchanged
 * parts of the tree are shared between entries — the real cost of a full stack
 * is ~100 × the changed path, not 100 × the song.
 */
export const HISTORY_LIMIT = 100;

/** Appends `snapshot`, evicting the oldest entries once past the limit. */
export function pushSnapshot(
  past: readonly SongSnapshot[],
  snapshot: SongSnapshot
): SongSnapshot[] {
  const next = [...past, snapshot];
  return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next;
}

/**
 * Records `previous` as an undo step for an edit that's about to be applied.
 * Clearing `future` is the point: once the user edits after undoing, the old
 * redo branch is unreachable and keeping it would let Redo jump to a state that
 * never followed from the current one.
 */
export function recordEdit(
  past: readonly SongSnapshot[],
  previous: SongSnapshot
): { past: SongSnapshot[]; future: SongSnapshot[] } {
  return { past: pushSnapshot(past, previous), future: [] };
}

/** The two stacks plus the snapshot to restore, or `null` for a no-op. */
export interface HistoryTransition {
  past: SongSnapshot[];
  future: SongSnapshot[];
  snapshot: SongSnapshot;
}

/**
 * Moves one step back: the newest `past` entry becomes the state to restore,
 * and `current` is pushed onto `future` so it can be redone. Returns `null`
 * when there's nothing to undo.
 */
export function applyUndo(
  past: readonly SongSnapshot[],
  future: readonly SongSnapshot[],
  current: SongSnapshot
): HistoryTransition | null {
  if (past.length === 0) return null;
  return {
    past: past.slice(0, -1),
    future: [...future, current],
    snapshot: past[past.length - 1],
  };
}

/**
 * The mirror of `applyUndo`. `future` is only ever populated by undoing, so it
 * needs no limit of its own — it can never grow longer than `past` already was.
 */
export function applyRedo(
  past: readonly SongSnapshot[],
  future: readonly SongSnapshot[],
  current: SongSnapshot
): HistoryTransition | null {
  if (future.length === 0) return null;
  return {
    past: [...past, current],
    future: future.slice(0, -1),
    snapshot: future[future.length - 1],
  };
}
