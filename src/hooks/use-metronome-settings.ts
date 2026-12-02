import { useState } from "react";

import {
  DEFAULT_METRONOME_VOLUME,
  METRONOME_MUTED_STORAGE_KEY,
  METRONOME_VOLUME_STORAGE_KEY,
} from "@/lib/constants";

function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return DEFAULT_METRONOME_VOLUME;
  return Math.min(1, Math.max(0, volume));
}

function readStoredVolume(): number {
  const raw = localStorage.getItem(METRONOME_VOLUME_STORAGE_KEY);
  if (raw === null) return DEFAULT_METRONOME_VOLUME;
  const value = Number(raw);
  return Number.isFinite(value) ? clampVolume(value) : DEFAULT_METRONOME_VOLUME;
}

function readStoredMuted(): boolean {
  return localStorage.getItem(METRONOME_MUTED_STORAGE_KEY) === "1";
}

/**
 * Global metronome volume/mute preference, persisted to `localStorage`
 * independently of `editor-store.ts` — same non-song-data reasoning as
 * `use-notation-style.ts` and `use-preview-font-size.ts`. This must not join
 * undo history, `serializeSongFile`, dirty tracking or `resetDraft`'s "New
 * Song" reset: it is a device preference, not part of the document.
 *
 * A plain per-mount `useState` seeded synchronously is enough because
 * `SettingsPage` and `EditorPage` are separate routes that fully
 * unmount/remount on navigation (see `src/pages/CLAUDE.md`).
 */
export function useMetronomeSettings() {
  const [volume, setVolumeState] = useState(readStoredVolume);
  const [muted, setMutedState] = useState(readStoredMuted);

  function setVolume(next: number) {
    const value = clampVolume(next);
    localStorage.setItem(METRONOME_VOLUME_STORAGE_KEY, String(value));
    setVolumeState(value);
  }

  function setMuted(next: boolean) {
    localStorage.setItem(METRONOME_MUTED_STORAGE_KEY, next ? "1" : "0");
    setMutedState(next);
  }

  function toggleMuted() {
    setMuted(!muted);
  }

  return { volume, muted, setVolume, setMuted, toggleMuted };
}
