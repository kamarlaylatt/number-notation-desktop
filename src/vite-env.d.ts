/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the backend API (`simple-notation-api`), e.g. `http://localhost`
   *  in dev (its Laravel Sail default, port 80). Read once by
   *  `src/lib/api-client.ts` and baked into the bundle by Vite at
   *  build time from the repo-root `.env` (distinct from `src-tauri/.env`,
   *  which `build.rs` bakes into the Rust binary). It ships inside the bundle,
   *  so it must never hold a secret.
   *
   *  Unset ⇒ the app runs with networking disabled and every request fails as
   *  `ApiError("not-configured")`. Changing the **host** here also requires
   *  adding it to `connect-src` in both CSP strings in
   *  `src-tauri/tauri.conf.json` — the two cannot be derived from each other. */
  readonly VITE_API_BASE_URL?: string;

  /** App version shown on `AboutPage` and sent as the `version` query param to
   *  `GET /api/version-check` (`src/lib/constants.ts`'s `APP_VERSION`, read by
   *  `use-version-check.ts`). Baked into the bundle by Vite at build time from
   *  the repo-root `.env`, same mechanism as `VITE_API_BASE_URL` above — but
   *  unlike that one, this always has a fallback (see `APP_VERSION`'s own doc
   *  comment) since a missing version shouldn't disable version-check the way
   *  a missing API URL disables networking. */
  readonly VITE_APP_VERSION?: string;

  /** GA4 measurement id (e.g. `G-XXXXXXXXXX`), read by `src/lib/analytics.ts`
   *  to fire a client-side `export` event when the user picks a format in the
   *  export dialog — replaces the earlier `POST /api/export-log` call to
   *  `simple-notation-api` (see `docs/backend-api-endpoints.md`). Baked into
   *  the bundle by Vite at build time, same mechanism as `VITE_API_BASE_URL`
   *  above. Unset ⇒ `isGaConfigured()` is false and tracking is a silent
   *  no-op — changing this also requires adding `googletagmanager.com`/
   *  `google-analytics.com` to `script-src`/`connect-src` in both CSP strings
   *  in `src-tauri/tauri.conf.json`. */
  readonly VITE_GA_MEASUREMENT_ID?: string;

  /** The pre-migration `.sn` format's build-time XOR key (formerly
   *  `src-tauri/.env`'s `SN_XOR_KEY`, baked into the Rust binary — see
   *  `docs/song-file-format.md`). Read only by
   *  `src/lib/legacy-sn-migration.ts`'s dev-mode "Migrate Legacy Songs"
   *  action, to recover `.sn` files saved before the key was removed. Not a
   *  real secret (every old compiled binary shipped it), but keep it out of
   *  git regardless — it's still the value that unlocks real old song files. */
  readonly VITE_LEGACY_SN_XOR_KEY?: string;

  /** Per-platform download URLs for the "Get the App" page (`/download`),
   *  read once by `src/lib/app-downloads.ts` and baked into the bundle by
   *  Vite at build time from the repo-root `.env`, same mechanism as
   *  `VITE_API_BASE_URL` above. Public URLs only — they ship in the bundle,
   *  so never a secret or a signed/expiring link. Unset/blank/invalid ⇒
   *  that platform joins the download page's grouped "Coming soon" panel
   *  with no QR code. Unlike
   *  `VITE_API_BASE_URL` these hosts need **no** `connect-src` entry: the
   *  page opens them via `useOpenExternal()` in the OS browser, so the
   *  webview never fetches from them. Set the same variables in the Vercel
   *  project env for the website build — a Git-based build never sees the
   *  gitignored local `.env`. */
  readonly VITE_DOWNLOAD_ANDROID_URL?: string;
  readonly VITE_DOWNLOAD_IOS_URL?: string;
  readonly VITE_DOWNLOAD_WINDOWS_URL?: string;
  readonly VITE_DOWNLOAD_MACOS_URL?: string;
  readonly VITE_DOWNLOAD_LINUX_URL?: string;

  /** URL of the browser build of Simple Notation, shown as the "Web" card
   *  ("Use on Web") on the download page (`/download`). Same env-driven
   *  normalization and no-CSP-entry reasoning as the `VITE_DOWNLOAD_*` vars
   *  above. Unset ⇒ Web joins the "Coming soon" panel. */
  readonly VITE_WEB_APP_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
