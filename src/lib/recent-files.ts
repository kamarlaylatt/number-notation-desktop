/**
 * Display metadata for a recent-file entry, for the Recent Songs page.
 *
 * On desktop a recent entry is an ordinary filesystem path
 * (`/home/me/Songs/Great God.sn`), so the filename is its last segment and
 * the location is the path itself — the same last-segment logic `build_menu`
 * uses in `src-tauri/src/lib.rs` for the native Recents submenu's labels.
 *
 * On Android the file was picked through the Storage Access Framework, which
 * never hands out a filesystem path: the dialog returns a `content://`
 * document URI, and that URI is what recents stores. Its last segment is the
 * provider's *document id*, not a filename — e.g.
 * `content://com.android.providers.downloads.documents/document/msf%3A10866`
 * is the Downloads provider's MediaStore row 10866, with the real name
 * nowhere in the URI — which is why printing it raw showed provider noise.
 * Only the `externalstorage` provider (Internal storage / SD card) embeds a
 * real relative path in its document id, so that's the one Android case a
 * filename can be recovered from; everywhere else the name line is omitted
 * and a friendly provider label stands in for the location.
 */
export interface RecentFileDisplay {
  /** Display filename, or null when the stored value carries none that can
   *  be recovered (Android URIs from the Downloads/media/Drive providers). */
  fileName: string | null;
  /** Where the file lives, for display: the full path on desktop, a provider
   *  label such as "Downloads" or "Internal storage › Download" on Android. */
  location: string;
}

const CONTENT_URI_PREFIX = "content://";

/** Friendly names for the SAF providers a picker realistically returns;
 *  anything else gets a generic label rather than its raw authority, since
 *  the authority string is exactly the noise this display exists to hide. */
const PROVIDER_LABELS: Record<string, string> = {
  "com.android.externalstorage.documents": "Device storage",
  "com.android.providers.downloads": "Downloads",
  "com.android.providers.downloads.documents": "Downloads",
  "com.android.providers.media": "Media storage",
  "com.android.providers.media.documents": "Media storage",
  "com.google.android.apps.docs.storage": "Google Drive",
  "com.google.android.apps.docs.storage.legacy": "Google Drive",
  media: "Media storage",
};

/** decodeURIComponent that tolerates malformed escapes — a corrupt URI
 *  should degrade to its raw form, not throw while rendering a list. */
function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function lastPathSegment(path: string): string | null {
  const segments = path.split(/[/\\]/).filter(Boolean);
  return segments.length ? segments[segments.length - 1] : null;
}

/** The percent-decoded document id from a SAF URI's path — the segment after
 *  the last `document` marker, for both plain `/document/<id>` URIs and
 *  `/tree/<id>/document/<id>` hybrid URIs. A tree-only (directory) URI has no
 *  document id and yields null. */
function documentIdFromUriPath(uriPath: string): string | null {
  const segments = uriPath.split("/").filter(Boolean);
  const documentIndex = segments.lastIndexOf("document");
  const raw = documentIndex === -1 ? null : segments[documentIndex + 1];
  return raw == null ? null : safeDecode(raw);
}

/** SAF volume ids are either `primary` (built-in storage), `home` (the
 *  provider's Documents root, which Android's Files app shows as
 *  "Documents"), or an opaque card id like `1B0F-3A2E` for removable
 *  storage. */
function volumeLabel(volume: string): string {
  const normalized = volume.toLowerCase();
  if (normalized === "primary") return "Internal storage";
  if (normalized === "home") return "Documents";
  return "SD card";
}

function describeContentUri(uri: string): RecentFileDisplay {
  const rest = uri.slice(CONTENT_URI_PREFIX.length);
  const slash = rest.indexOf("/");
  const authority = (slash === -1 ? rest : rest.slice(0, slash)).toLowerCase();
  const documentId = documentIdFromUriPath(slash === -1 ? "" : rest.slice(slash));
  const providerLabel = PROVIDER_LABELS[authority] ?? "Android storage";

  // `externalstorage` document ids are `<volume>:<relative/path>`, where the
  // relative path is the real one on the volume — the only Android provider
  // whose id carries the actual filename.
  if (authority === "com.android.externalstorage.documents" && documentId !== null) {
    const colon = documentId.indexOf(":");
    const volume = colon === -1 ? documentId : documentId.slice(0, colon);
    const relativePath = colon === -1 ? "" : documentId.slice(colon + 1);
    const parts = relativePath.split("/").filter(Boolean);
    return {
      fileName: parts.length ? parts[parts.length - 1] : null,
      location: [volumeLabel(volume), ...parts.slice(0, -1)].join(" › "),
    };
  }

  return { fileName: null, location: providerLabel };
}

/** Display metadata for a stored recent-file path, content URI or not. */
export function describeRecentFile(path: string): RecentFileDisplay {
  if (path.startsWith(CONTENT_URI_PREFIX)) return describeContentUri(path);
  return { fileName: lastPathSegment(path), location: path };
}

/** Best-effort single-line label for one recent file — the migration toast
 *  names individual failed files, so it needs one string; falls back to the
 *  location label when the URI carries no recoverable filename. */
export function recentFileDisplayName(path: string): string {
  const { fileName, location } = describeRecentFile(path);
  return fileName ?? location;
}
