import type { PreviewMode } from "@/lib/music";

/** Client-side GA4 tracking for local editor interactions: the export flow
 *  (`trackExport`, replacing the earlier backend-side `/api/export-log`
 *  endpoint — see `docs/backend-api-endpoints.md`), the Chord/Lyrics
 *  structure tab (`trackTabView`), and the Preview panel's chord-notation
 *  mode (`trackPreviewModeView`). All three exist because none of these are
 *  route changes — they're local component state inside `EditorPage` — so
 *  none of them show up in GA4 on their own; see each function's doc
 *  comment below.
 *
 *  Like `api-client.ts`, this is a transport wrapper rather than pure logic
 *  and is deliberately left out of the test suite: script injection and
 *  `window.gtag` need a real browser, which the repo's plain-`node` Vitest
 *  environment doesn't provide.
 *
 *  Per-page view tracking is deliberately **not** implemented here — GA4's
 *  Enhanced Measurement ("Page changes based on browser history events",
 *  on by default for a web stream) already listens for `history.pushState`
 *  and fires its own `page_view` with the correct `page_location` for every
 *  `react-router-dom` navigation, with no code needed. A manual
 *  `gtag('event', 'page_view', …)` call on route change was tried and
 *  reverted: it fired *alongside* Enhanced Measurement's own hit rather than
 *  replacing it (confirmed via a `gtm.historyChange-v2` `dataLayer` push),
 *  double-counting every navigation even with `send_page_view: false` passed
 *  to `config` — that flag only suppresses the *initial* automatic
 *  page_view, not Enhanced Measurement's history-based one. Reports →
 *  Engagement → Pages and screens already answers "views per page" from the
 *  `page_path`/`page_location` GA collects on its own. The three functions
 *  below cover exactly the interactions Enhanced Measurement *can't* see:
 *  in-page toggles that never touch the URL. */

/** Baked in at build time by Vite from the repo-root `.env`. Empty when unset
 *  — tracking is then a silent no-op rather than throwing, the same posture
 *  as `api-client.ts`'s `API_BASE_URL`/`isApiConfigured()`. */
export const GA_MEASUREMENT_ID = (import.meta.env.VITE_GA_MEASUREMENT_ID ?? "").trim();

export function isGaConfigured(): boolean {
  return GA_MEASUREMENT_ID !== "";
}

type GtagFn = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: GtagFn;
  }
}

let gtagScriptInjected = false;

/** Injects the gtag.js bootstrap once per page load and defines
 *  `window.gtag`. No-ops without a measurement id, outside a browser (SSR/
 *  tests), or on a repeat call. */
function ensureGtagLoaded(): void {
  if (gtagScriptInjected || !isGaConfigured() || typeof document === "undefined") return;
  gtagScriptInjected = true;

  window.dataLayer = window.dataLayer ?? [];
  // **Must push the `arguments` object, not a spread array.** gtag.js decides
  // whether a `dataLayer` entry is a *command* (`js`/`config`/`event`) or an
  // ordinary data push by testing for an Arguments object; a plain `Array`
  // lands in the second bucket and is silently ignored. Rewriting this as
  // `(...args) => push(args)` — which reads like the obvious modern
  // equivalent — therefore breaks tracking completely and without any error:
  // even `config` never registers, so gtag.js never sends a single
  // `/g/collect` request and GA shows zero events forever. That exact
  // regression is why this is spelled the old-fashioned way.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", GA_MEASUREMENT_ID);

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
  document.head.appendChild(script);
}

/** Shared send path for every GA4 event this file fires: load gtag.js (once),
 *  then fire `name`/`params`. Every exported tracking function below is a
 *  thin, typed wrapper over this, so the "GA blocked, not configured, a
 *  non-browser environment ⇒ silent no-op" contract described in
 *  `src/hooks/CLAUDE.md` (the user never asked for these requests, so a
 *  dropped ping isn't something to interrupt them about) lives in one place
 *  rather than being repeated per event. */
function sendEvent(name: string, params: Record<string, unknown>): void {
  try {
    ensureGtagLoaded();
    if (typeof window.gtag !== "function") return;
    window.gtag("event", name, params);
  } catch {
    // Silently dropped — see this file's top doc comment.
  }
}

export interface ExportTrackingPayload {
  exportType: "pdf" | "copy" | "html" | "share-pdf" | "share-html";
  previewType: PreviewMode;
}

/** Fires a GA4 `export` event — mirrors the old `ExportLogPayload` shape so
 *  nothing downstream (dashboards, whoever reads the numbers) has to learn a
 *  new field naming. */
export function trackExport(payload: ExportTrackingPayload): void {
  sendEvent("export", {
    export_type: payload.exportType,
    preview_type: payload.previewType,
  });
}

/** "Chord" vs "Lyrics" — the friendly label, not `EditorPage`'s internal
 *  `structureTab` value (`"edit" | "lyrics"`); not reused from
 *  `editor-toolbar.tsx`'s exported `StructureTab` type since `lib` may not
 *  import from `components` (root `CLAUDE.md`'s layering rule) — the caller
 *  maps `"edit"` → `"chord"` before calling this. */
export type EditorStructureTabView = "chord" | "lyrics";

/** Fires a GA4 `select_edit_tab` event when the user switches between the
 *  Chord and Lyrics structure tabs — a local toggle inside `EditorPage`, not
 *  a route change, so GA4's automatic tracking never sees it (see this
 *  file's top doc comment). Called from the exact spot the tab changes, not
 *  from an effect keyed on the state value — a page remount (navigating away
 *  and back) would otherwise inflate counts with a "switch" the user never
 *  actually made. */
export function trackTabView(tab: EditorStructureTabView): void {
  sendEvent("select_edit_tab", { tab });
}

/** Fires a GA4 `select_preview_mode` event when the user changes the Preview
 *  panel's chord-notation mode (Chords / C & L / Clean L / Lyrics) — same
 *  "local toggle, not a route change" reasoning as `trackTabView` above, and
 *  the same call-site-not-effect timing. */
export function trackPreviewModeView(mode: PreviewMode): void {
  sendEvent("select_preview_mode", { preview_type: mode });
}
