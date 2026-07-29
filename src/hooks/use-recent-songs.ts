import { useEffect, useRef, useState } from "react";
import { recentFileDisplayName } from "@/lib/recent-files";
import type { useSongFileIo } from "@/hooks/use-song-file-io";

export type RecentSongStatus = "loading" | "ready" | "error";

export interface RecentSongEntry {
  path: string;
  fileName: string;
  title: string | null;
  status: RecentSongStatus;
}

type FileIo = ReturnType<typeof useSongFileIo>;

/**
 * Owns the Recent Songs page's data. Fetches the recent-path list on open,
 * then reads each file's title independently (not `Promise.all`, so one
 * moved/deleted/corrupt file doesn't hold up the rest of the list).
 */
export function useRecentSongs(fileIo: FileIo, open: boolean) {
  const [entries, setEntries] = useState<RecentSongEntry[]>([]);

  // Read through a ref rather than depending on `fileIo` directly — its
  // functions aren't memoized, so depending on it would re-run the fetch on
  // every render instead of just when the page opens.
  const fileIoRef = useRef(fileIo);
  fileIoRef.current = fileIo;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    (async () => {
      const paths = await fileIoRef.current.getRecentFiles();
      if (cancelled) return;
      setEntries(
        paths.map((path) => ({
          path,
          fileName: recentFileDisplayName(path),
          title: null,
          status: "loading",
        }))
      );

      for (const path of paths) {
        fileIoRef.current
          .readSongTitle(path)
          .then((title) => {
            if (cancelled) return;
            setEntries((prev) =>
              prev.map((e) => (e.path === path ? { ...e, title, status: "ready" } : e))
            );
          })
          .catch(() => {
            if (cancelled) return;
            setEntries((prev) =>
              prev.map((e) => (e.path === path ? { ...e, status: "error" } : e))
            );
          });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  async function clear() {
    await fileIoRef.current.clearRecentFiles();
    setEntries([]);
  }

  return { entries, clear };
}
