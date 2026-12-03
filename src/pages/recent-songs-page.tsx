import { HistoryIcon, Trash2Icon, XIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { EDITOR_SHELL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useSongFileIo } from "@/hooks/use-song-file-io";
import { useRecentSongs, type RecentSongEntry } from "@/hooks/use-recent-songs";

function entryTitleLabel(entry: RecentSongEntry): string {
  if (entry.status === "loading") return "Loading…";
  if (entry.status === "error") return "Couldn't read this file";
  return entry.title?.trim() || "Untitled song";
}

/** Full-viewport "page" (as opposed to the bottom-sheet/AlertDialog patterns
 *  used in `components/chord-builder/`) listing every recent song with its
 *  title, filename when one can be recovered, and location. The location is
 *  the full path on desktop, but a friendly provider label on Android, where
 *  the stored path is a SAF content:// URI with no filename in it — see
 *  `describeRecentFile` in lib/recent-files.ts. */
export function RecentSongsPage() {
  const navigate = useNavigate();
  const fileIo = useSongFileIo();
  const { entries, clear } = useRecentSongs(fileIo);

  const onClose = () => navigate("/");
  // The editor screen owns the one unsaved-changes guard instance — see
  // src/pages/CLAUDE.md's "Guard coordination across pages" — so opening an
  // entry just hands the path back via router state rather than guarding here.
  const onOpenEntry = (path: string) => navigate("/", { state: { openPath: path } });

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="rack-brushed border-b border-border bg-card pt-[var(--safe-top)]">
        <div className={cn(EDITOR_SHELL, "flex items-center justify-between gap-2 py-3")}>
          <div className="rack-label flex items-center gap-2 text-[0.9375rem]">
            <HistoryIcon className="size-4" />
            Recent Songs
          </div>
          <div className="flex items-center gap-2">
            {entries.length > 0 && (
              <Button variant="outline" size="sm" onClick={clear}>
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
                    className="rack-key w-full p-3 text-left"
                  >
                    <div
                      className={cn(
                        "font-medium",
                        entry.status !== "ready" && "text-muted-foreground italic"
                      )}
                    >
                      {entryTitleLabel(entry)}
                    </div>
                    {entry.fileName && (
                      <div className="truncate text-sm text-muted-foreground">
                        {entry.fileName}
                      </div>
                    )}
                    <div className="break-all font-mono text-xs text-muted-foreground/70">
                      {entry.location}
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
