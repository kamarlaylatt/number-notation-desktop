import { useState } from "react";

import { DOWNLOAD_BANNER_DISMISSED_STORAGE_KEY } from "@/lib/constants";

function readDismissed(): boolean {
  return localStorage.getItem(DOWNLOAD_BANNER_DISMISSED_STORAGE_KEY) === "1";
}

/**
 * Whether the under-header "Get the App" banner (`download-banner.tsx`) has
 * been dismissed. Persisted to `localStorage` independently of
 * `editor-store.ts` — same non-song-data reasoning as
 * `use-notation-style.ts`: no undo, dirty tracking or `resetDraft`
 * participation. Seeded synchronously from storage at mount (the
 * `useNotationStyle` pattern) so a returning visitor never sees the banner
 * flash before it's hidden. Owned by `App.tsx`, the one place mounted for
 * the whole session, so dismissal survives navigation between pages.
 */
export function useDownloadBanner() {
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(readDismissed);

  function dismissBanner() {
    localStorage.setItem(DOWNLOAD_BANNER_DISMISSED_STORAGE_KEY, "1");
    setBannerDismissed(true);
  }

  return { bannerDismissed, dismissBanner };
}
