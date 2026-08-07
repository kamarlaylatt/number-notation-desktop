import { useState } from "react";

import { PREVIEW_FONT_SIZE_STORAGE_KEY } from "@/lib/constants";
import { type PreviewFontSize } from "@/lib/music";

export type { PreviewFontSize };

const VALID_SIZES: PreviewFontSize[] = ["base", "lg", "xl", "2xl"];

function readStoredSize(): PreviewFontSize {
  const stored = localStorage.getItem(PREVIEW_FONT_SIZE_STORAGE_KEY);
  return VALID_SIZES.includes(stored as PreviewFontSize) ? (stored as PreviewFontSize) : "base";
}

/** Global preview text-size preference, persisted to `localStorage`
 *  independently of `editor-store.ts` — same non-song-data reasoning as
 *  `useNotationStyle` (`src/hooks/CLAUDE.md`). A plain per-mount `useState`
 *  seeded synchronously is enough, since `SettingsPage` and `EditorPage` are
 *  separate routes that fully unmount/remount on navigation. */
export function usePreviewFontSize() {
  const [fontSize, setFontSizeState] = useState<PreviewFontSize>(readStoredSize);

  function setFontSize(size: PreviewFontSize) {
    localStorage.setItem(PREVIEW_FONT_SIZE_STORAGE_KEY, size);
    setFontSizeState(size);
  }

  return { fontSize, setFontSize };
}
