/** Platforms the "Get the App" page (`/download`) offers a download for.
 *  `web` is the browser version — useful from the installed desktop/Android
 *  app, and a quick way to continue on another device via its QR code. */
export type AppDownloadPlatform = "android" | "ios" | "windows" | "macos" | "linux" | "web";

/** Where a configured download URL actually points, by host. The download
 *  page uses this to word the button/blurb honestly: store-specific wording
 *  ("Get on Google Play") only when the URL really is that store, generic
 *  download wording for any other link (a direct APK, a project page,
 *  TestFlight, …) — the URL in `.env` is whatever the release actually
 *  publishes, not necessarily a store listing. */
export type DownloadLinkKind = "google-play" | "app-store" | "direct";

/** Classifies a (already normalized) download URL by hostname. Exact host
 *  match only, so `play.google.com.evil.example` doesn't pass as Play.
 *  Unparsable input degrades to `"direct"` (generic wording) rather than
 *  throwing — the targets are normalized upstream, so this is belt-and-
 *  braces, but a mis-worded button is the worst outcome either way. */
export function classifyDownloadLink(url: string): DownloadLinkKind {
  let hostname: string;
  try {
    hostname = new URL(url).hostname;
  } catch {
    return "direct";
  }
  if (hostname === "play.google.com") return "google-play";
  if (hostname === "apps.apple.com" || hostname === "itunes.apple.com") {
    return "app-store";
  }
  return "direct";
}

export interface AppDownloadTarget {
  platform: AppDownloadPlatform;
  /** Card heading on the download page, e.g. "Android". */
  label: string;
  /** Where the card's button (and QR code) points, or `null` when no URL is
   *  configured yet — the platform then joins the download page's grouped
   *  "Coming soon" panel instead of getting its own card. */
  url: string | null;
}

/**
 * Normalizes one raw download-URL env value: trims surrounding whitespace
 * (env values pasted into the Vercel dashboard routinely carry a trailing
 * newline), and accepts only absolute `http:`/`https:` URLs. Anything else —
 * unset, empty, a relative path, another scheme, unparsable — collapses to
 * `null`, which puts the platform in the download page's grouped
 * "Coming soon" panel rather than a
 * broken link or a QR code encoding garbage. Forgiving in the same spirit as
 * `parseSongFile`'s scalar coercion: a bad value degrades one card, never
 * the page.
 */
export function normalizeDownloadUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:" ? trimmed : null;
  } catch {
    return null;
  }
}

/**
 * The download targets the "Get the App" page renders, in display order.
 * URLs come from repo-root `.env` (`VITE_DOWNLOAD_*_URL`, see `.env.example`),
 * baked into the bundle by Vite at build time like `VITE_API_BASE_URL` — so
 * changing a URL means rebuilding/redeploying, never a runtime fetch. The
 * values are public URLs visible in the shipped bundle; never put a secret
 * or a signed/expiring link here. Unset ⇒ `null` ⇒ grouped "Coming soon"
 * panel entry on the download page.
 *
 * No CSP entry is needed for these hosts: the page opens them through
 * `useOpenExternal()` (the OS browser), so nothing is fetched or loaded by
 * the webview itself — unlike `VITE_API_BASE_URL`, which crosses `fetch`
 * and therefore `connect-src`.
 */
export const APP_DOWNLOAD_TARGETS: AppDownloadTarget[] = [
  {
    platform: "android",
    label: "Android",
    url: normalizeDownloadUrl(import.meta.env.VITE_DOWNLOAD_ANDROID_URL),
  },
  {
    platform: "ios",
    label: "iOS",
    url: normalizeDownloadUrl(import.meta.env.VITE_DOWNLOAD_IOS_URL),
  },
  {
    platform: "windows",
    label: "Windows",
    url: normalizeDownloadUrl(import.meta.env.VITE_DOWNLOAD_WINDOWS_URL),
  },
  {
    platform: "macos",
    label: "macOS",
    url: normalizeDownloadUrl(import.meta.env.VITE_DOWNLOAD_MACOS_URL),
  },
  {
    platform: "linux",
    label: "Linux",
    url: normalizeDownloadUrl(import.meta.env.VITE_DOWNLOAD_LINUX_URL),
  },
  {
    platform: "web",
    label: "Web",
    url: normalizeDownloadUrl(import.meta.env.VITE_WEB_APP_URL),
  },
];
