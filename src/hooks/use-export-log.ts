import { apiRequest } from "@/lib/api-client";
import type { ExportLogPayload } from "@/lib/api";

/**
 * Fires `POST /api/export-log` — analytics only. Per the endpoint's own doc
 * comment, no response body is consumed and any 2xx is fine, so unlike every
 * other hook here this one deliberately does **not** follow the "toast on
 * failure" contract (see the `src/hooks/CLAUDE.md` network-hooks section): the
 * user never asked for this request, so a dropped analytics ping is not
 * something to interrupt them about. Failures are swallowed silently.
 */
export function useExportLog() {
  return function logExport(payload: ExportLogPayload): void {
    void apiRequest("/api/export-log", { method: "POST", body: payload }).catch(() => {
      // Silently dropped — see doc comment above.
    });
  };
}
