import { useEffect, useState } from "react";

import { apiRequest, isApiConfigured } from "@/lib/api-client";
import type { ContactInfo } from "@/lib/api";

/**
 * Fetches `GET /api/contact` once, on mount. Same "silent, not a toast-worthy
 * failure" reasoning as `use-version-check.ts`: `AboutPage` already ships
 * with placeholder `CONTACT_METHODS` for exactly this case, so a failed or
 * unconfigured fetch just means the placeholders keep showing — the same
 * "ship the layout ahead of the real content, degrade instead of erroring"
 * idea as `SupportPage`'s QR `onError` fallback, just at the hook layer
 * instead of an `<img>`'s.
 */
export function useContact(): ContactInfo | null {
  const [contact, setContact] = useState<ContactInfo | null>(null);

  useEffect(() => {
    if (!isApiConfigured()) return;

    let cancelled = false;

    apiRequest<ContactInfo>("/api/contact")
      .then((response) => {
        if (!cancelled) setContact(response);
      })
      .catch(() => {
        // Silently ignored — see doc comment above.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return contact;
}
