import { useEffect, useRef, useState } from "react";
import { describeRecentFile } from "@/lib/recent-files";
import type { useSongFileIo } from "@/hooks/use-song-file-io";

export type RecentSongStatus = "loading" | "ready" | "error";

export interface RecentSongEntry {
  path: string;
  /** Null when the path carries no recoverable name — most Android
   *  content:// providers, see `describeRecentFile` in lib/recent-files.ts. */
  fileName: string | null;
  /** Full path on desktop, a friendly provider label on Android. */
  location: string;
  title: string | null;
  status: RecentSongStatus;
}

type FileIo = ReturnType<typeof useSongFileIo>;

/**
 * Owns the Recent Songs page's data. Fetches the recent-path list on mount,
 * then reads each file's title independently (not `Promise.all`, so one
 * moved/deleted/corrupt file doesn't hold up the rest of the list).
 */
export function useRecentSongs(fileIo: FileIo) {
  const [entries, setEntries] = useState<RecentSongEntry[]>([]);

  // Read through a ref rather than depending on `fileIo` directly — its
  // functions aren't memoized, so depending on it would re-run the fetch on
  // every render instead of just once per mount.
  const fileIoRef = useRef(fileIo);
  fileIoRef.current = fileIo;

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const paths = await fileIoRef.current.getRecentFiles();
      if (cancelled) return;
      setEntries(
        paths.map((path) => {
          const display = describeRecentFile(path);
          return {
            path,
            fileName: display.fileName,
            location: display.location,
            title: null,
            status: "loading",
          };
        })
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
  }, []);

  async function clear() {
    await fileIoRef.current.clearRecentFiles();
    setEntries([]);
  }

  return { entries, clear };
}
