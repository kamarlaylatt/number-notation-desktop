import { MusicIcon } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { EDITOR_SHELL } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-sm">
      <div className={cn(EDITOR_SHELL, "flex h-14 items-center justify-between")}>
        <div className="flex items-center gap-2 font-heading font-semibold">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <MusicIcon className="size-4" />
          </span>
          <span>Simple Notation</span>
        </div>

        <nav className="flex items-center gap-1.5">
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
