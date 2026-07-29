import { HistoryIcon, Trash2Icon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EDITOR_SHELL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { RecentSongEntry } from "@/hooks/use-recent-songs";

interface Props {
  open: boolean;
  entries: RecentSongEntry[];
  onOpenEntry: (path: string) => void;
  onClear: () => void;
  onClose: () => void;
}

function entryTitleLabel(entry: RecentSongEntry): string {
  if (entry.status === "loading") return "Loading…";
  if (entry.status === "error") return "Couldn't read this file";
  return entry.title?.trim() || "Untitled song";
}

/** Full-viewport "page" (as opposed to the bottom-sheet/AlertDialog patterns
 *  used elsewhere in this directory) listing every recent song with its
 *  title, filename, and full path. */
export default function RecentSongsPage({ open, entries, onOpenEntry, onClear, onClose }: Props) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="border-b border-border pt-[env(safe-area-inset-top)]">
        <div className={cn(EDITOR_SHELL, "flex items-center justify-between gap-2 py-3")}>
          <div className="flex items-center gap-2 font-semibold">
            <HistoryIcon className="size-4" />
            Recent Songs
          </div>
          <div className="flex items-center gap-2">
            {entries.length > 0 && (
              <Button variant="outline" size="sm" onClick={onClear}>
                <Trash2Icon className="size-3.5" />
                Clear All
              </Button>
            )}
            <Button variant="ghost" size="icon-sm" onClick={onClose} title="Close">
              <XIcon className="size-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className={cn(EDITOR_SHELL, "py-4")}>
          {entries.length === 0 ? (
            <p className="py-20 text-center text-muted-foreground">No recent songs yet.</p>
          ) : (
            <ul className="space-y-2">
              {entries.map((entry) => (
                <li key={entry.path}>
                  <button
                    onClick={() => onOpenEntry(entry.path)}
                    className="w-full rounded-md border border-border p-3 text-left transition-colors hover:bg-muted"
                  >
                    <div
                      className={cn(
                        "font-medium",
                        entry.status !== "ready" && "text-muted-foreground italic"
                      )}
                    >
                      {entryTitleLabel(entry)}
                    </div>
                    <div className="truncate text-sm text-muted-foreground">
                      {entry.fileName}
                    </div>
                    <div className="break-all font-mono text-xs text-muted-foreground/70">
                      {entry.path}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
