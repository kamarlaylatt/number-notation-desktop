import { DownloadIcon, XIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { EDITOR_SHELL } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * The dismissible "Get the App" strip rendered directly under `SiteHeader`
 * (in `App.tsx`, web builds only — see below). It is deliberately
 * **non-sticky**: it sits in normal flow inside `#app-scroll-root`, so
 * scrolling carries it away under the sticky `EditorToolbar` and the
 * editor recovers the height. Making it sticky instead would move the
 * toolbar's `top-[var(--header-h)]` offset and the split-layout preview
 * column's `--editor-chrome-h` measurement with it (both hand-maintained
 * invariants — see `src/components/CLAUDE.md`).
 *
 * Presentational apart from the router: like `SiteHeader` it calls
 * `useNavigate` itself to reach `/download`, and takes `onDismiss` as a
 * prop because the dismissed state (a `localStorage` read/write) lives in
 * `hooks/use-download-banner.ts`, owned by `App.tsx`. `App.tsx` only
 * renders it while `!isTauri()` and not yet dismissed — a user who already
 * installed the desktop/Android app has nothing to download, and the
 * permanent "Get the App" entries (toolbar ⋮ menu, About page) remain for
 * anyone who wants a link to another platform.
 */
export function DownloadBanner({ onDismiss }: { onDismiss: () => void }) {
  const navigate = useNavigate();

  return (
    <div className="border-b border-border bg-card">
      <div className={cn(EDITOR_SHELL, "flex items-center gap-2.5 py-2")}>
        <span className="rack-inset flex size-7 shrink-0 items-center justify-center text-primary">
          <DownloadIcon className="size-4" />
        </span>
        <p className="min-w-0 flex-1 text-sm text-foreground">
          <span className="font-medium">Get the Simple Notation app</span>{" "}
          <span className="text-muted-foreground">
            for desktop &amp; Android — free, and your songs stay on your device.
          </span>
        </p>
        <Button size="sm" className="shrink-0" onClick={() => navigate("/download")}>
          Download
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0"
          aria-label="Dismiss download banner"
          title="Dismiss"
          onClick={onDismiss}
        >
          <XIcon className="size-4" />
        </Button>
      </div>
    </div>
  );
}
