import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
// `/wdth` — not the package root, which ships a wght-only file. The width axis
// is what lets `.rack-label` set condensed silkscreen labels via `font-stretch`.
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
// Sonner's own stylesheet, imported so Vite bundles it into the app's CSS asset
// instead of leaving sonner to inject a `<style>` element at runtime. That
// injection is silently blocked in a *bundled* Tauri app and only there: Tauri
// stamps `nonce="__TAURI_STYLE_NONCE__"` onto every `<style>` in index.html at
// build time and appends the matching `'nonce-…'` to `style-src`, and a nonce in
// `style-src` makes `'unsafe-inline'` inert per CSP3 — so sonner's un-nonced
// injection loses, the toaster renders with no `position: fixed`, and toasts lay
// out below the viewport where they can never be seen. `npm run dev`/`tauri dev`
// serve index.html straight from Vite, un-rewritten, which is why toasts work
// there. Keep this import (and see the CSP note in components/ui/CLAUDE.md)
// before reaching for `dangerousDisableAssetCspModification`.
import "sonner/dist/styles.css";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
