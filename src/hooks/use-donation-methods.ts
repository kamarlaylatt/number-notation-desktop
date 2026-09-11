import { useEffect, useState } from "react";

import { apiRequest, isApiConfigured } from "@/lib/api-client";
import type { DonationMethodOption } from "@/lib/api";

export interface DonationMethodsState {
  methods: DonationMethodOption[];
  /** True only until the first fetch settles — never true again after, so a
   *  slow network doesn't repeatedly flash `SupportPage`'s form back to a
   *  loading state. */
  loading: boolean;
  /** Set when the fetch failed or the app isn't configured to reach the
   *  backend at all. Unlike `use-contact.ts`/`use-version-check.ts`, there is
   *  no local fallback content to degrade to here — the whole point of this
   *  hook is that the method list no longer lives in the frontend — so
   *  `SupportPage` needs to know about this failure to show its own message,
   *  rather than the failure being silently swallowed. */
  error: boolean;
}

/**
 * Fetches `GET /api/donation-methods` once, on mount, for `SupportPage`'s
 * method picker and QR display. Unlike the other four network hooks
 * (`src/hooks/CLAUDE.md`), this one exposes `loading`/`error` instead of
 * either toasting (nothing was submitted) or silently falling back to
 * placeholder content (there isn't any) — the donation form has nothing
 * useful to show without this data, so the page needs to know all three
 * states to render the right thing.
 */
export function useDonationMethods(): DonationMethodsState {
  const [state, setState] = useState<DonationMethodsState>({
    methods: [],
    loading: true,
    error: false,
  });

  useEffect(() => {
    if (!isApiConfigured()) {
      setState({ methods: [], loading: false, error: true });
      return;
    }

    let cancelled = false;

    apiRequest<DonationMethodOption[]>("/api/donation-methods")
      .then((methods) => {
        if (!cancelled) setState({ methods, loading: false, error: false });
      })
      .catch(() => {
        if (!cancelled) setState({ methods: [], loading: false, error: true });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
