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
