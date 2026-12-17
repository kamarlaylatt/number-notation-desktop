/** Read from `VITE_APP_VERSION` (repo-root `.env`), baked in by Vite at build
 *  time like `VITE_API_BASE_URL` — falls back to the literal below if unset
 *  (e.g. a stray `npm run dev` without a local `.env`) rather than disabling
 *  version-check the way a missing API URL disables networking. Still kept in
 *  sync with `package.json`'s `version`, `src-tauri/tauri.conf.json`'s
 *  `version`, and `src-tauri/Cargo.toml`'s `version` by hand — none of the
 *  four is derived from another, so bump all four together on a release.
 *  Shown on `AboutPage` and sent as the `version` query param to
 *  `GET /api/version-check` (`use-version-check.ts`), so the two share this
 *  one constant rather than each hardcoding it. */
export const APP_VERSION = import.meta.env.VITE_APP_VERSION || "0.1.1";

/** Public privacy policy, served as a static page from `public/privacy.html`
 *  with the website deploy — `https://simple-notation-app.vercel.app/privacy.html`.
 *  Linked from `AboutPage`; Google Play requires the policy to be reachable
 *  both from the store listing and from inside the app. Change this if the
 *  site moves to a custom domain. */
export const PRIVACY_POLICY_URL =
  "https://simple-notation-app.vercel.app/privacy.html";

/** Duration of the bottom-sheet close animation; keep in sync with the
 *  `duration-[…]` classes on the chord picker sheet. */
export const PANEL_CLOSE_ANIMATION_MS = 180;

export const DEFAULT_TEMPO = 70;
export const TEMPO_MIN = 20;
export const TEMPO_MAX = 400;

export const MAX_TITLE_LENGTH = 200;

export const MAX_STYLE_LENGTH = 60;

export const MAX_LYRIC_LINE_LENGTH = 500;

export const MAX_QUALITY_LENGTH = 16;

/** Upper bound for song files we attempt to parse; real songs are a few KB. */
export const MAX_SONG_FILE_BYTES = 1_000_000;

/** Pixels a pointer must travel before a drag starts (lets clicks through). */
export const DRAG_ACTIVATION_DISTANCE = 5;

/** Centring, padding and responsive width ladder for the app shell. Shared by
 *  `SiteHeader`, `EditorToolbar` and the editor pane shell so all three stay
 *  aligned at every breakpoint — don't hardcode a `max-w-*` at those call sites. */
export const EDITOR_SHELL = "mx-auto w-full px-4 max-w-lg md:max-w-2xl lg:max-w-7xl";

/** Viewport width at which the editor switches to the two-column split layout.
 *  Must stay in sync with the `lg:` breakpoint (64rem) used in `EDITOR_SHELL`. */
export const SPLIT_LAYOUT_QUERY = "(min-width: 64rem)";

/** localStorage key for the "dash vs slash" rest-notation preference — a
 *  global UI preference (see `use-notation-style.ts`), not song data, so it
 *  lives outside `chord-editor-draft`. */
export const NOTATION_STYLE_STORAGE_KEY = "chord-notation-style";

/** localStorage key for the preview text-size preference (see
 *  `use-preview-font-size.ts`) — same reasoning as `NOTATION_STYLE_STORAGE_KEY`:
 *  a global UI preference, not song data. */
export const PREVIEW_FONT_SIZE_STORAGE_KEY = "chord-preview-font-size";

/** localStorage key recording that the under-header download banner was
 *  dismissed (`use-download-banner.ts`) — engagement state, not song data,
 *  so it stays out of `chord-editor-draft`, undo history and dirty tracking
 *  like the other keys here. `"1"` once dismissed; never shown again. */
export const DOWNLOAD_BANNER_DISMISSED_STORAGE_KEY = "chord-download-banner-dismissed";

/** localStorage keys for the metronome volume/mute preferences (see
 *  `use-metronome-settings.ts`) — global UI state, not song data, so they stay
 *  out of `editor-store.ts`, undo history and dirty tracking. */
/** Which tab the chord picker sheet opens on (`use-chord-tab-default.ts`).
 *  A global editor preference, not song data — kept out of `editor-store.ts`
 *  for the same reason as `NOTATION_STYLE_STORAGE_KEY` above. */
export const CHORD_TAB_STORAGE_KEY = "chord-picker-default-tab";

export const METRONOME_VOLUME_STORAGE_KEY = "chord-metronome-volume";
export const METRONOME_MUTED_STORAGE_KEY = "chord-metronome-muted";

/** Initial click volume (0..1) before the user has moved the Settings slider. */
export const DEFAULT_METRONOME_VOLUME = 0.7;

/** localStorage key for the recurring "support Simple Notation" prompt's
 *  progression (`{ version, saveCount, triggerAt }`, see
 *  `use-support-prompt.ts` and `lib/support-prompt.ts`) — engagement state, not
 *  song data, so it stays out of `editor-store.ts`, undo history and dirty
 *  tracking. */
export const SUPPORT_PROMPT_STORAGE_KEY = "chord-support-prompt";

/** How long `apiRequest` waits before aborting (see `lib/api-client.ts`). A
 *  webview `fetch` against an unreachable host otherwise hangs indefinitely
 *  with no user-visible failure — the spinner just never stops. */
export const API_TIMEOUT_MS = 15_000;
