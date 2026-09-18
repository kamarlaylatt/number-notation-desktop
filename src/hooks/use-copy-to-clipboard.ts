import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { toast } from "sonner";
import { isTauri } from "@/lib/platform";

/**
 * Copies plain text to the system clipboard, with a toast on success/failure.
 *
 * Mirrors `use-open-external.ts`'s Tauri-vs-browser split: the app also runs
 * as a plain website, where `@tauri-apps/plugin-clipboard-manager` has
 * nothing to talk to, so `navigator.clipboard.writeText` is used instead of
 * gating this feature on `isTauri()` entirely. `use-song-file-io.ts` already
 * calls the same plugin's `writeText` for the "Copy Text" preview export,
 * but that hook is song-draft-focused (native file/dialog/clipboard calls
 * for the *song*) — this one exists separately so unrelated UI (e.g.
 * `AboutPage`'s contact rows) doesn't need to pull in that hook's file I/O.
 */
export function useCopyToClipboard() {
  return async function copyToClipboard(text: string, label = "Copied") {
    try {
      if (isTauri()) {
        await writeText(text);
      } else {
        await navigator.clipboard.writeText(text);
      }
      toast.success(label);
    } catch (err) {
      toast.error(`Could not copy: ${String(err)}`);
    }
  };
}
