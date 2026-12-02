import { useRef, useState } from "react";

import { SUPPORT_PROMPT_STORAGE_KEY } from "@/lib/constants";
import {
  createSupportPromptProgress,
  isSupportPromptPending,
  normalizeSupportPromptProgress,
  recordSupportPromptSave,
  type SupportPromptProgress,
} from "@/lib/support-prompt";

function readStoredProgress(): SupportPromptProgress {
  try {
    const raw = localStorage.getItem(SUPPORT_PROMPT_STORAGE_KEY);
    if (raw === null) return createSupportPromptProgress();
    return normalizeSupportPromptProgress(JSON.parse(raw));
  } catch {
    // Corrupt JSON (or storage blocked entirely) falls back to a fresh
    // counter rather than disabling the prompt forever.
    return createSupportPromptProgress();
  }
}

function persistProgress(progress: SupportPromptProgress) {
  try {
    localStorage.setItem(SUPPORT_PROMPT_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Quota/private-mode failures only cost persistence across restarts; the
    // in-memory counter still advances for this session.
  }
}

/**
 * Counts successful saves and opens the recurring "support Simple Notation"
 * dialog every random 10–20 saves. Same localStorage-backed, non-song-data
 * reasoning as `use-notation-style.ts`/`use-metronome-settings.ts`: this must
 * not join undo history, `serializeSongFile`, dirty tracking or
 * `resetDraft`'s "New Song" reset.
 *
 * `recordSave` is called from `use-song-file-io.ts` only after a write has
 * actually succeeded — a cancelled Save As dialog or a failed write must not
 * count. The progression itself is pure and tested in `lib/support-prompt.ts`;
 * this hook is just its persistence + dialog-open state.
 *
 * `dismissPrompt` is the acknowledgment and the cycle boundary: it persists a
 * fresh cycle (`saveCount: 0`, new random trigger) and closes the dialog. A
 * pending prompt reopens on mount, so reloading/remounting can't lose it, and
 * the dialog deliberately ignores Escape/backdrop close to make sure the only
 * exits are the explicit buttons.
 *
 * A ref mirrors the state so two saves dispatched before React re-renders
 * can't both read the same `saveCount` and skip a number. The `useState`
 * value is only the seed for that ref; it is never rendered.
 */
export function useSupportPrompt() {
  const [initialProgress] = useState<SupportPromptProgress>(readStoredProgress);
  const progressRef = useRef(initialProgress);
  // A prompt that was earned but never acknowledged reopens here.
  const [promptOpen, setPromptOpen] = useState(
    () => isSupportPromptPending(initialProgress)
  );

  function recordSave() {
    const result = recordSupportPromptSave(progressRef.current);
    progressRef.current = result.progress;
    persistProgress(result.progress);
    if (result.shouldPrompt) setPromptOpen(true);
  }

  function dismissPrompt() {
    const next = createSupportPromptProgress();
    progressRef.current = next;
    persistProgress(next);
    setPromptOpen(false);
  }

  return {
    promptOpen,
    recordSave,
    dismissPrompt,
  };
}
