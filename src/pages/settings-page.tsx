import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { SettingsIcon, XIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useNotationStyle } from "@/hooks/use-notation-style";
import { EDITOR_SHELL } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** Full-viewport "page" (see src/pages/CLAUDE.md's page-vs-overlay test),
 *  reached from `SiteHeader`'s gear icon: the dark-mode switch (the header's
 *  own `ThemeToggle` stays as the one-tap shortcut — both just read/write the
 *  same `next-themes` state, so there's nothing to keep in sync) and the
 *  chord-notation-style segmented control (`use-notation-style.ts`), a
 *  separate global preference persisted independently of the song draft. */
export function SettingsPage() {
  const navigate = useNavigate();
  const { resolvedTheme, setTheme } = useTheme();
  const { notationStyle, setNotationStyle } = useNotationStyle();
  const [mounted, setMounted] = useState(false);

  // Avoid a flash — the resolved theme is only known on the client.
  useEffect(() => setMounted(true), []);

  const isDark = mounted && resolvedTheme === "dark";
  const onClose = () => navigate("/");

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="rack-brushed border-b border-border bg-card pt-[var(--safe-top)]">
        <div className={cn(EDITOR_SHELL, "flex items-center justify-between gap-2 py-3")}>
          <div className="rack-label flex items-center gap-2 text-[0.9375rem]">
            <SettingsIcon className="size-4" />
            Settings
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} title="Close">
            <XIcon className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className={cn(EDITOR_SHELL, "py-4")}>
          <div className="rack-panel flex items-center justify-between gap-4 p-4">
            <div>
              <div className="font-medium">Dark Mode</div>
              <div className="text-sm text-muted-foreground">
                Switch between the blackface and silverface looks.
              </div>
            </div>
            <Switch
              checked={isDark}
              onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
              aria-label="Toggle dark mode"
            />
          </div>

          <div className="rack-panel flex items-center justify-between gap-4 p-4 mt-4">
            <div>
              <div className="font-medium">Chord Notation</div>
              <div className="text-sm text-muted-foreground">
                Choose how held/repeated beats are shown in the preview.
              </div>
            </div>
            <div className="rack-segment text-xs">
              <button
                onClick={() => setNotationStyle("dash")}
                aria-pressed={notationStyle === "dash"}
                aria-label="Dash notation"
                className="py-1.5 px-4"
              >
                -
              </button>
              <button
                onClick={() => setNotationStyle("slash")}
                aria-pressed={notationStyle === "slash"}
                aria-label="Slash notation"
                className="py-1.5 px-4"
              >
                /
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
