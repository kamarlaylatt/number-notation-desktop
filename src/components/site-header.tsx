import { MusicIcon } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-sm">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
        <div className="flex items-center gap-2 font-heading font-semibold">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <MusicIcon className="size-4" />
          </span>
          <span>Number Notation</span>
        </div>

        <nav className="flex items-center gap-1.5">
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
