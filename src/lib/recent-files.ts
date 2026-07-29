/** Best-effort display filename for a recent-file path, for the Recent Songs
 *  page. Mirrors the same last-path-segment logic `build_menu` uses in
 *  src-tauri/src/lib.rs for the native Recents submenu's labels — on Android,
 *  `path` is a `content://` URI rather than a filesystem path, so this is
 *  only ever an approximation there, same as on the Rust side. */
export function recentFileDisplayName(path: string): string {
  const segments = path.split(/[/\\]/).filter(Boolean);
  return segments.length ? segments[segments.length - 1] : path;
}
