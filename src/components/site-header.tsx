import { SettingsIcon, Share2Icon } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { EDITOR_SHELL } from "@/lib/constants";
import { isMobilePlatform } from "@/lib/platform";
import { cn } from "@/lib/utils";

/** The app mark, matching public/icon.svg: a jianpu "1" — the numeral plus the
 *  underline that halves its duration in number notation. Inlined rather than
 *  loaded from the icon file so it inherits `currentColor` and stays crisp at
 *  header size. Exported so `AboutPage` reuses the same source instead of a
 *  second copy of the path data — `className` defaults to header size but
 *  lets that caller size it up. */
export function AppMark({ className = "h-4 w-auto" }: { className?: string }) {
  return (
    <svg viewBox="0 0 148 284" className={cn("fill-current", className)} aria-hidden="true">
      <polygon points="86,8 86,68 32,102 8,58" />
      <rect x="86" y="8" width="54" height="200" rx="6" />
      <rect x="8" y="248" width="132" height="28" rx="10" />
    </svg>
  );
}

export function SiteHeader({
  onShareHtml,
}: {
  /** One-tap "Share HTML" handler, registered by `EditorPage` through `App`
   *  while it's mounted — the header itself stays presentational (no store,
   *  no Tauri) and only renders the key on the editor route. */
  onShareHtml?: (() => void) | null;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (
    // The rack's top faceplate. `h-14` is load-bearing — it plus the status-bar
    // inset below make up `--header-h` (globals.css), which EditorToolbar sticks
    // to and `--editor-chrome-h` is measured from. Keep the padding expressed as
    // `--safe-top` rather than inlining `env(...)` again, so the header's real
    // height and everything measuring from it can't drift apart.
    // See src/components/CLAUDE.md.
    //
    // Light mode paints the top faceplate in --primary (the burnt amber) as a
    // brand bar — logo + wordmark in primary-foreground. Dark mode keeps the
    // graphite faceplate: `dark:` restores the card fill and foreground, so the
    // "blackface" look is unchanged. `.rack-brushed` stays in both themes for
    // the machined top/bottom edge. Keys on the bar use `variant="on-primary"`
    // so their hover/press states stay legible on the amber.
    <header className="rack-brushed sticky top-0 z-40 border-b border-primary bg-primary pt-[var(--safe-top)] text-primary-foreground backdrop-blur-sm dark:border-border dark:bg-card/95 dark:text-foreground">
      <div className={cn(EDITOR_SHELL, "flex h-14 items-center justify-between")}>
        <div className="flex items-center gap-2.5">
          <span className="rack-inset flex size-7 items-center justify-center text-primary">
            <AppMark />
          </span>
          <span className="rack-label text-[0.9375rem]">Simple Notation</span>
        </div>

        <nav className="flex items-center gap-1.5">
          {pathname === "/" && onShareHtml && isMobilePlatform() && (
            <Button
              variant="on-primary"
              size="icon-sm"
              aria-label="Share HTML"
              onClick={onShareHtml}
            >
              <Share2Icon className="size-4" />
            </Button>
          )}
          <ThemeToggle />
          <Button
            variant="on-primary"
            size="icon-sm"
            aria-label="Settings"
            onClick={() => navigate("/settings")}
          >
            <SettingsIcon className="size-4" />
          </Button>
        </nav>
      </div>
    </header>
  );
}
