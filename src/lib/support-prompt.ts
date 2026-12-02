/**
 * Recurring "support Simple Notation" prompt. Every successful save is counted,
 * and each cycle opens the prompt on a randomly chosen save between
 * `SUPPORT_PROMPT_MIN_SAVES` and `SUPPORT_PROMPT_MAX_SAVES` (inclusive).
 * Dismissing/acting on the prompt starts the next cycle at zero with a fresh
 * random trigger, so it repeats every 10–20 saves.
 *
 * This module is pure; the localStorage-backed state and the dialog's open
 * state live in `src/hooks/use-support-prompt.ts`. Keeping the progression and
 * normalization here means they run in the node test environment like the rest
 * of `lib/`.
 */

export const SUPPORT_PROMPT_MIN_SAVES = 10;
export const SUPPORT_PROMPT_MAX_SAVES = 20;

export interface SupportPromptProgress {
  /** Storage schema marker. Versions 1/2 also stored a `shown` flag because
   *  the prompt was one-shot; v3 repeats in cycles and resets on
   *  acknowledgment, so that flag is gone (older records' `shown` is ignored
   *  and the preserved count makes an already-earned prompt open once). */
  version: 3;
  /** Successful saves since the current cycle began — not distinct songs. */
  saveCount: number;
  /** 1-based save in this cycle that opens the prompt. */
  triggerAt: number;
}

/** Picks the 1-based save index that fires the prompt. `random` is injectable
 *  so the bounds are testable without mocking `Math.random`. */
export function pickSupportPromptTrigger(
  random: () => number = Math.random
): number {
  const span = SUPPORT_PROMPT_MAX_SAVES - SUPPORT_PROMPT_MIN_SAVES + 1;
  const offset = Math.min(span - 1, Math.floor(random() * span));
  return SUPPORT_PROMPT_MIN_SAVES + offset;
}

export function createSupportPromptProgress(
  random: () => number = Math.random
): SupportPromptProgress {
  return {
    version: 3,
    saveCount: 0,
    triggerAt: pickSupportPromptTrigger(random),
  };
}

/** True once this cycle has reached its trigger. The prompt stays pending —
 *  and therefore reopens on mount — until the user acknowledges it. */
export function isSupportPromptPending(
  progress: SupportPromptProgress
): boolean {
  return progress.saveCount >= progress.triggerAt;
}

/** Records one successful save and reports whether the prompt should be open.
 *  It stays true for every save past the trigger until the cycle is reset, so
 *  a reload/remount can't silently drop the prompt. */
export function recordSupportPromptSave(
  progress: SupportPromptProgress
): { progress: SupportPromptProgress; shouldPrompt: boolean } {
  const next = { ...progress, saveCount: progress.saveCount + 1 };
  return { progress: next, shouldPrompt: isSupportPromptPending(next) };
}

/** Coerces whatever came out of localStorage into a usable progress object,
 *  in the same forgiving spirit as `parseSongFile`: clamp or drop bad fields
 *  rather than rejecting the whole value. A missing/invalid `triggerAt` gets a
 *  fresh random one instead of silently disabling the feature.
 *
 * Older records (v1/v2) are upgraded by keeping `saveCount`/`triggerAt` and
 * ignoring `shown`: those versions marked it when the dialog merely opened, so
 * an already-earned prompt reopens once and then enters the recurring cycle. */
export function normalizeSupportPromptProgress(
  value: unknown,
  random: () => number = Math.random
): SupportPromptProgress {
  if (typeof value !== "object" || value === null) {
    return createSupportPromptProgress(random);
  }

  const raw = value as Record<string, unknown>;
  const saveCount =
    typeof raw.saveCount === "number" &&
    Number.isFinite(raw.saveCount) &&
    raw.saveCount >= 0
      ? Math.floor(raw.saveCount)
      : 0;

  const triggerAt =
    typeof raw.triggerAt === "number" && Number.isFinite(raw.triggerAt)
      ? Math.min(
          SUPPORT_PROMPT_MAX_SAVES,
          Math.max(SUPPORT_PROMPT_MIN_SAVES, Math.floor(raw.triggerAt))
        )
      : pickSupportPromptTrigger(random);

  return { version: 3, saveCount, triggerAt };
}
