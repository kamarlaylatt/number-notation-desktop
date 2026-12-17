import { useCallback, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { ThemeProvider } from "@/components/theme-provider";
import { SiteHeader } from "@/components/site-header";
import { Toaster } from "@/components/ui/sonner";
import { VersionCheckDialog } from "@/components/version-check-dialog";
import { useVersionCheck } from "@/hooks/use-version-check";
import { AboutPage } from "@/pages/about-page";
import { EditorPage } from "@/pages/editor-page";
import { FeedbackPage } from "@/pages/feedback-page";
import { RecentSongsPage } from "@/pages/recent-songs-page";
import { SettingsPage } from "@/pages/settings-page";
import { SupportPage } from "@/pages/support-page";

function App() {
  // Checked once here, not in EditorPage, since pages fully unmount/remount
  // on navigation (src/pages/CLAUDE.md) but "a check on launch" should mean
  // once per app session, not once per visit back to "/".
  const versionCheck = useVersionCheck();

  // The header's one-tap Share HTML key lives outside `<Routes>`, but the
  // action needs `EditorPage`'s hub state (current preview mode, format
  // tracking, `useSongFileIo`). `EditorPage` registers a stable handler here
  // on mount and clears it on unmount; the header only shows the key while
  // one is registered (and only on `/`). The `() => handler` wrap stops
  // React treating the handler itself as a state updater function.
  const [shareHtmlHandler, setShareHtmlHandler] = useState<(() => void) | null>(null);
  const registerShareHtmlHandler = useCallback((handler: (() => void) | null) => {
    setShareHtmlHandler(() => handler);
  }, []);

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <VersionCheckDialog
        open={versionCheck?.forceUpdate ?? false}
        latestVersion={versionCheck?.latestVersion ?? ""}
        updateUrl={versionCheck?.updateUrl}
        message={versionCheck?.message}
      />
      {/* BrowserRouter, not MemoryRouter — the app also runs as a plain
          website in a browser, where the address bar should track the active
          screen (e.g. show `/recent-songs`) and support back/forward. Vite's
          dev server and Tauri's bundled `frontendDist` both serve `index.html`
          for any unknown path, so a hard refresh on a non-root route still
          works; a future static-host deploy needs an equivalent SPA rewrite
          rule. See src/pages/CLAUDE.md. */}
      <BrowserRouter>
        {/* `id` is load-bearing: `html`/`body` are pinned `overflow-hidden`
            (globals.css), so this div — not `window` — is the only element
            that ever scrolls. `use-scroll-collapse.ts` looks it up by this id
            since a scroll listener has to attach to the actual scrolling
            element. `SiteHeader` sits inside the router but outside
            `<Routes>` since it's fixed chrome across every page, not a
            per-route element. */}
        <div id="app-scroll-root" className="h-dvh overflow-y-auto flex flex-col">
          <SiteHeader onShareHtml={shareHtmlHandler} />
          <main className="flex flex-1 flex-col">
            <Routes>
              <Route
                path="/"
                element={<EditorPage registerShareHtmlHandler={registerShareHtmlHandler} />}
              />
              <Route path="/recent-songs" element={<RecentSongsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/feedback" element={<FeedbackPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/support" element={<SupportPage />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
      <Toaster />
    </ThemeProvider>
  );
}

export default App;
