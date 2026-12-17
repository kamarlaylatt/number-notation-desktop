/** True when running inside the Tauri webview; false in a plain browser tab. */
export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/** True on Android. Its file paths are `content://` URIs, resolvable only via
 *  the fs plugin's JNI bridge — never via a plain Rust `std::fs` call, unlike
 *  every other Tauri desktop target. */
export function isAndroid(): boolean {
  return typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);
}

/** Coarse OS of the current browser, for the download page's "your device"
 *  badge. Deliberately cruder than a full UA parser: it only has to pick
 *  which platform card to highlight, and a wrong guess just loses a badge. */
export type DetectedPlatform = "android" | "ios" | "windows" | "macos" | "linux" | "other";

/** Classifies a user-agent string. Android is checked before Linux (Android
 *  UAs contain "Linux"), and iPhone/iPad UAs — which contain "like Mac OS X"
 *  — are classified as iOS before the macOS check, so an iPhone browser gets
 *  the iOS card's "your device" badge instead of macOS's. Takes the UA as an
 *  argument so the classification is unit-testable without a DOM `navigator`. */
export function detectPlatform(
  userAgent: string =
    typeof navigator !== "undefined" ? navigator.userAgent : ""
): DetectedPlatform {
  if (/android/i.test(userAgent)) return "android";
  if (/iphone|ipad|ipod/i.test(userAgent)) return "ios";
  if (/windows/i.test(userAgent)) return "windows";
  if (/macintosh|mac os x/i.test(userAgent)) return "macos";
  if (/linux/i.test(userAgent)) return "linux";
  return "other";
}

/** True on phone/tablet platforms (Android/iOS), including their browsers —
 *  used to show mobile-only affordances such as the header Share key. Unlike
 *  a viewport breakpoint this survives landscape phones and doesn't appear
 *  in a narrow desktop window. */
export function isMobilePlatform(
  userAgent: string =
    typeof navigator !== "undefined" ? navigator.userAgent : ""
): boolean {
  const platform = detectPlatform(userAgent);
  return platform === "android" || platform === "ios";
}
