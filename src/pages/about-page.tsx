import { XIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { AppMark } from "@/components/site-header";
import { EDITOR_SHELL } from "@/lib/constants";
import { cn } from "@/lib/utils";

// Kept in sync with `package.json`'s `version` and `tauri.conf.json`'s
// `version` by hand, the same way the product name is kept in sync across
// its five call sites (root CLAUDE.md) — there's no build-time injection of
// either today.
const APP_VERSION = "0.1.0";

/** Full-viewport "page" (see src/pages/CLAUDE.md's page-vs-overlay test),
 *  reached from `SiteHeader`'s info icon. Static content only — no store,
 *  no hooks beyond navigation. */
export function AboutPage() {
  const navigate = useNavigate();
  const onClose = () => navigate("/");

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="rack-brushed border-b border-border bg-card pt-[var(--safe-top)]">
        <div className={cn(EDITOR_SHELL, "flex items-center justify-between gap-2 py-3")}>
          <div className="rack-label text-[0.9375rem]">About</div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} title="Close">
            <XIcon className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className={cn(EDITOR_SHELL, "py-4")}>
          <div className="rack-panel flex flex-col items-center gap-3 p-6 text-center">
            <span className="rack-inset flex size-14 items-center justify-center text-primary">
              <AppMark className="h-6 w-auto" />
            </span>
            <div>
              <div className="rack-label text-lg">Simple Notation</div>
              <div className="text-sm text-muted-foreground">Version {APP_VERSION}</div>
            </div>
            <p className="max-w-prose text-sm text-muted-foreground">
              A chord-chart editor for number notation — write songs as scale
              degrees, assemble them from reusable sections, and export to
              PDF or plain text. Runs on desktop and Android.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
