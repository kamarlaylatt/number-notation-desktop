import { openUrl } from "@tauri-apps/plugin-opener";
import { isTauri } from "@/lib/platform";

/**
 * Opens a URL (http(s), `mailto:`, `tel:`, …) in the OS's default handler —
 * browser, mail client, dialer — instead of the app's own webview.
 *
 * Tauri's webview only ever renders the app's own origin; a plain
 * `<a href="https://…">` either has its navigation silently blocked or
 * replaces the whole app with a blank page, since there's nothing at that
 * external origin the webview is allowed to load. A plain browser tab needs
 * no such workaround — `window.open` there behaves exactly like a normal
 * link — so this only reaches for the Tauri plugin when `isTauri()`.
 */
export function useOpenExternal() {
  return async function openExternal(url: string) {
    if (isTauri()) {
      await openUrl(url);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };
}
