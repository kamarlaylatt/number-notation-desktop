import { useEffect, useState } from "react";

import { apiRequest, isApiConfigured } from "@/lib/api-client";
import type { VersionCheckPlatform, VersionCheckResponse } from "@/lib/api";
import { APP_VERSION } from "@/lib/constants";
import { isAndroid } from "@/lib/platform";

/**
 * Checks `GET /api/version-check` once, on mount, and reports the result so
 * a caller (`App.tsx`) can gate a blocking dialog on `forceUpdate`. Doesn't
 * follow the toast-on-failure network-hook contract (`src/hooks/CLAUDE.md`):
 * a version check is invisible background housekeeping, not something the
 * user asked for, so being offline or misconfigured should never itself
 * block the app — it just means `result` stays `null`, same as "haven't
 * checked yet." Only a genuine `forceUpdate: true` from the server blocks.
 */
export function useVersionCheck(): VersionCheckResponse | null {
  const [result, setResult] = useState<VersionCheckResponse | null>(null);

  useEffect(() => {
    if (!isApiConfigured()) return;

    let cancelled = false;
    const platform: VersionCheckPlatform = isAndroid() ? "android" : "desktop";

    apiRequest<VersionCheckResponse>("/api/version-check", {
      query: { platform, version: APP_VERSION },
    })
      .then((response) => {
        if (!cancelled) setResult(response);
      })
      .catch(() => {
        // Silently ignored — see doc comment above.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return result;
}
