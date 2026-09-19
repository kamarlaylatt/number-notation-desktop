import { trackExport, type ExportTrackingPayload } from "@/lib/analytics";

/**
 * Fires a GA4 `export` event — analytics only, replacing the earlier
 * `useExportLog`/`POST /api/export-log` call to `simple-notation-api` (see
 * root CLAUDE.md and `docs/backend-api-endpoints.md`). Kept as its own hook
 * even though it no longer goes through `apiRequest()` — same "not pure, not
 * Tauri either" justification as `use-media-query.ts` — so the component
 * layer still never reaches into `lib/` directly for this. Per the "invisible
 * background housekeeping" contract in this file's CLAUDE.md, failures are
 * swallowed silently by `trackExport` itself; this hook never throws.
 */
export function useExportTracking() {
  return function trackExportEvent(payload: ExportTrackingPayload): void {
    trackExport(payload);
  };
}
