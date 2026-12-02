import { describe, expect, it } from "vitest";
import {
  createSupportPromptProgress,
  isSupportPromptPending,
  normalizeSupportPromptProgress,
  pickSupportPromptTrigger,
  recordSupportPromptSave,
  SUPPORT_PROMPT_MAX_SAVES,
  SUPPORT_PROMPT_MIN_SAVES,
} from "@/lib/support-prompt";

describe("pickSupportPromptTrigger", () => {
  it("stays inside the inclusive save window", () => {
    expect(pickSupportPromptTrigger(() => 0)).toBe(SUPPORT_PROMPT_MIN_SAVES);
    expect(pickSupportPromptTrigger(() => 0.999999)).toBe(SUPPORT_PROMPT_MAX_SAVES);

    for (let i = 0; i < 200; i++) {
      const trigger = pickSupportPromptTrigger();
      expect(trigger).toBeGreaterThanOrEqual(SUPPORT_PROMPT_MIN_SAVES);
      expect(trigger).toBeLessThanOrEqual(SUPPORT_PROMPT_MAX_SAVES);
    }
  });
});

describe("recordSupportPromptSave", () => {
  it("counts a cycle and stays pending from the trigger onward", () => {
    let progress = createSupportPromptProgress(() => 0); // triggerAt = 10

    for (let save = 1; save < SUPPORT_PROMPT_MIN_SAVES; save++) {
      const result = recordSupportPromptSave(progress);
      progress = result.progress;
      expect(result.shouldPrompt).toBe(false);
      expect(progress.saveCount).toBe(save);
    }

    const first = recordSupportPromptSave(progress);
    expect(first.shouldPrompt).toBe(true);
    expect(first.progress.saveCount).toBe(SUPPORT_PROMPT_MIN_SAVES);
    expect(isSupportPromptPending(first.progress)).toBe(true);

    // Extra saves before acknowledgment keep the prompt pending, so a lost or
    // ignored dialog can't consume the cycle.
    const again = recordSupportPromptSave(first.progress);
    expect(again.shouldPrompt).toBe(true);
  });

  it("starts a fresh 10–20 cycle after a reset", () => {
    let progress = createSupportPromptProgress(() => 0); // triggerAt = 10
    for (let save = 0; save < SUPPORT_PROMPT_MIN_SAVES; save++) {
      progress = recordSupportPromptSave(progress).progress;
    }
    expect(isSupportPromptPending(progress)).toBe(true);

    // Acknowledging creates a new cycle with a fresh trigger.
    progress = createSupportPromptProgress(() => 0.999999); // triggerAt = 20
    expect(progress.saveCount).toBe(0);

    for (let save = 1; save < SUPPORT_PROMPT_MAX_SAVES; save++) {
      const result = recordSupportPromptSave(progress);
      progress = result.progress;
      expect(result.shouldPrompt).toBe(false);
    }

    expect(recordSupportPromptSave(progress).shouldPrompt).toBe(true);
  });
});

describe("normalizeSupportPromptProgress", () => {
  it("re-rolls a missing or malformed value", () => {
    expect(normalizeSupportPromptProgress(null, () => 0)).toEqual({
      version: 3,
      saveCount: 0,
      triggerAt: SUPPORT_PROMPT_MIN_SAVES,
    });
    expect(normalizeSupportPromptProgress("nonsense", () => 0.999999)).toEqual({
      version: 3,
      saveCount: 0,
      triggerAt: SUPPORT_PROMPT_MAX_SAVES,
    });
  });

  it("clamps bad counters and preserves valid ones", () => {
    expect(
      normalizeSupportPromptProgress(
        { saveCount: Number.NaN, triggerAt: 99 },
        () => 0
      )
    ).toEqual({
      version: 3,
      saveCount: 0,
      triggerAt: SUPPORT_PROMPT_MAX_SAVES,
    });

    expect(
      normalizeSupportPromptProgress({ version: 3, saveCount: 7, triggerAt: 12 })
    ).toEqual({ version: 3, saveCount: 7, triggerAt: 12 });
  });

  it("upgrades older one-shot records and ignores their shown flag", () => {
    // v1/v2 marked `shown` merely because the dialog opened. Preserve the
    // progress so an already-earned prompt reopens once, then recurs.
    expect(
      normalizeSupportPromptProgress({
        version: 2,
        saveCount: 16,
        triggerAt: 16,
        shown: true,
      })
    ).toEqual({ version: 3, saveCount: 16, triggerAt: 16 });

    expect(
      normalizeSupportPromptProgress({ saveCount: 7, triggerAt: 12, shown: true })
    ).toEqual({ version: 3, saveCount: 7, triggerAt: 12 });
  });
});
