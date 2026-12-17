import { useEffect, useMemo, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile } from "@tauri-apps/plugin-fs";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { buildPreviewText, type PreviewMode } from "@/lib/music";
import { buildSongPdf } from "@/lib/pdf-export";
import { buildSongHtml } from "@/lib/html-export";
import { isAndroid, isTauri } from "@/lib/platform";
import { decodeLegacyXorSongFile } from "@/lib/legacy-sn-migration";
import { recentFileDisplayName } from "@/lib/recent-files";
import {
  decodeSongFile,
  encodeSongFile,
  nextIdFor,
  serializeSongFile,
} from "@/lib/song-file";
import { useEditorStore } from "@/store/editor-store";
import { useNotationStyle } from "@/hooks/use-notation-style";
import { usePreviewFontSize } from "@/hooks/use-preview-font-size";
import { useSupportPrompt } from "@/hooks/use-support-prompt";

/** Browser fallback for native save: triggers a normal file download. */
function downloadBytes(bytes: Uint8Array, filename: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Browser fallback for native open: prompts via a hidden file input and
 *  resolves with the chosen file, or null if the user cancelled. `oncancel`
 *  covers the no-selection case on current browsers; older ones that don't
 *  fire it just leave this promise unresolved, same as a native dialog the
 *  user never answers. */
function pickBrowserFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/**
 * Native save/open/export for the current draft. All Tauri file APIs live
 * here; paths come from the dialog plugin or the recents menu. Desktop reads
 * and writes go through the read_song_file/write_song_file Rust commands
 * (src-tauri/src/lib.rs) rather than the fs plugin, so a remembered path
 * works regardless of whether the dialog plugin granted it fs-plugin scope in
 * this session — Android is the one platform that still needs the fs
 * plugin, since only it can resolve a content:// URI.
 */
export function useSongFileIo() {
  const title = useEditorStore((s) => s.title);
  const tempo = useEditorStore((s) => s.tempo);
  const style = useEditorStore((s) => s.style);
  const structure = useEditorStore((s) => s.structure);
  const currentFilePath = useEditorStore((s) => s.currentFilePath);
  const savedSnapshot = useEditorStore((s) => s.savedSnapshot);
  const setCurrentFilePath = useEditorStore((s) => s.setCurrentFilePath);
  const setSavedSnapshot = useEditorStore((s) => s.setSavedSnapshot);
  const loadSong = useEditorStore((s) => s.loadSong);
  const resetDraft = useEditorStore((s) => s.resetDraft);
  const { notationStyle } = useNotationStyle();
  const { fontSize } = usePreviewFontSize();
  const supportPrompt = useSupportPrompt();

  const baseName = title.trim() || "song";
  const isDirty = useMemo(
    () => serializeSongFile(title, tempo, style, structure) !== savedSnapshot,
    [title, tempo, style, structure, savedSnapshot]
  );

  // Developer-only features (e.g. Export JSON) are gated on the build-time
  // APP_MODE baked into the Rust binary — see get_app_mode in src-tauri/src/lib.rs.
  const [isDevMode, setIsDevMode] = useState(false);
  useEffect(() => {
    if (!isTauri()) return;
    invoke<boolean>("get_app_mode")
      .then(setIsDevMode)
      .catch(() => {});
  }, []);

  function rememberRecent(path: string) {
    invoke("add_recent_file", { path }).catch(() => {});
  }

  /** Reads a song file's raw bytes off disk/content-URI. See
   *  read_song_file's doc comment in src-tauri/src/lib.rs for why desktop
   *  goes through the Rust command instead of the fs plugin. */
  async function readSongBytes(path: string): Promise<Uint8Array> {
    return isAndroid()
      ? await readFile(path)
      : new Uint8Array(await invoke<number[]>("read_song_file", { path }));
  }

  async function getRecentFiles(): Promise<string[]> {
    return invoke<string[]>("get_recent_files");
  }

  async function clearRecentFiles(): Promise<void> {
    await invoke("clear_recent_files");
  }

  /** Reads just the title out of a recent song file, without loading it into
   *  the editor draft — used by the Recent Songs page to label each entry. */
  async function readSongTitle(path: string): Promise<string> {
    const bytes = await readSongBytes(path);
    const parsed = await decodeSongFile(bytes);
    return parsed.title;
  }

  async function writeSongTo(path: string) {
    // Keep the plain JSON string for dirty-tracking; the .sn bytes are
    // compressed + obfuscated on disk.
    const snapshot = serializeSongFile(title, tempo, style, structure);
    const bytes = await encodeSongFile(title, tempo, style, structure);
    // Android needs the fs plugin's content:// URI support; everywhere else,
    // write straight through Rust so a remembered path (e.g. from Recents)
    // doesn't depend on the fs plugin's session-scoped dialog grant — see
    // read_song_file's doc comment in src-tauri/src/lib.rs.
    if (isAndroid()) {
      await writeFile(path, bytes);
    } else {
      await invoke("write_song_file", { path, bytes: Array.from(bytes) });
    }
    setCurrentFilePath(path);
    setSavedSnapshot(snapshot);
    rememberRecent(path);
    supportPrompt.recordSave();
    toast.success("Song saved");
  }

  /** Browser fallback for both saveSong/saveSongAs: there's no writable path
   *  to remember (no File System Access API in use here, matching the rest
   *  of the app's plain-`fetch`/no-extra-permissions posture), so this always
   *  triggers a fresh download rather than distinguishing "save" from "save
   *  as" the way the native dialog flow does. Still updates `currentFilePath`/
   *  `savedSnapshot` so `isDirty` and the unsaved-changes guard treat the
   *  download as a real save, same as `writeSongTo` does for the Tauri path. */
  async function downloadSongFile(): Promise<boolean> {
    const snapshot = serializeSongFile(title, tempo, style, structure);
    const bytes = await encodeSongFile(title, tempo, style, structure);
    downloadBytes(bytes, `${baseName}.sn`, "application/octet-stream");
    setCurrentFilePath(`${baseName}.sn`);
    setSavedSnapshot(snapshot);
    supportPrompt.recordSave();
    toast.success("Song downloaded");
    return true;
  }

  /** Smart save: writes silently once a path is known. Returns whether it's
   *  now safe to proceed with a destructive action (false = cancelled/failed). */
  async function saveSong(): Promise<boolean> {
    if (!isTauri()) return downloadSongFile();
    try {
      if (currentFilePath) {
        try {
          await writeSongTo(currentFilePath);
          return true;
        } catch {
          // The remembered path may no longer be writable (e.g. a deleted
          // file, or an Android content:// URI whose grant expired) — fall
          // back to Save As.
          setCurrentFilePath(null);
          toast.info("Couldn't save to the previous location — choose where to save.");
        }
      }
      const path = await save({
        defaultPath: `${baseName}.sn`,
        filters: [{ name: "Song", extensions: ["sn"] }],
      });
      if (!path) return false; // user cancelled
      await writeSongTo(path);
      return true;
    } catch (err) {
      toast.error(`Could not save song: ${String(err)}`);
      return false;
    }
  }

  async function saveSongAs(): Promise<boolean> {
    if (!isTauri()) return downloadSongFile();
    try {
      const path = await save({
        defaultPath: `${baseName}.sn`,
        filters: [{ name: "Song", extensions: ["sn"] }],
      });
      if (!path) return false; // user cancelled
      await writeSongTo(path);
      return true;
    } catch (err) {
      toast.error(`Could not save song: ${String(err)}`);
      return false;
    }
  }

  async function savePdf(mode: PreviewMode) {
    const bytes = buildSongPdf(title, tempo, style, structure, mode, notationStyle, fontSize);

    if (!isTauri()) {
      downloadBytes(bytes, `${baseName}.pdf`, "application/pdf");
      toast.success("PDF downloaded");
      return;
    }

    try {
      const path = await save({
        defaultPath: `${baseName}.pdf`,
        filters: [{ name: "PDF", extensions: ["pdf"] }],
      });
      if (!path) return; // user cancelled
      await writeFile(path, bytes);
      toast.success("PDF exported");
    } catch (err) {
      toast.error(`Could not export PDF: ${String(err)}`);
    }
  }

  async function saveHtml(mode: PreviewMode) {
    const html = buildSongHtml(title, tempo, style, structure, mode, notationStyle, fontSize);
    const bytes = new TextEncoder().encode(html);

    if (!isTauri()) {
      downloadBytes(bytes, `${baseName}.html`, "text/html");
      toast.success("HTML downloaded");
      return;
    }

    try {
      const path = await save({
        defaultPath: `${baseName}.html`,
        filters: [{ name: "HTML", extensions: ["html"] }],
      });
      if (!path) return; // user cancelled
      await writeFile(path, bytes);
      toast.success("HTML exported");
    } catch (err) {
      toast.error(`Could not export HTML: ${String(err)}`);
    }
  }

  /** Filename for the native share temp file. Keeps the title readable but
   *  strips separators/control characters so it's always a plain basename. */
  function shareBaseName(): string {
    return (
      title
        .trim()
        .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
        .trim()
        .slice(0, 80) || "song"
    );
  }

  /** Hands a generated export to the OS share sheet when possible:
   *  - Tauri Android/Windows/macOS: write it to the cache dir via Rust, then
   *    `tauri-plugin-sharekit` (Android `Intent.ACTION_SEND` + FileProvider,
   *    Windows DataTransferManager, macOS NSSharingServicePicker).
   *  - Plain browser / mobile web: Web Share API with a `File` when the
   *    browser supports sharing files.
   *  - Anything else (Tauri Linux, desktop browser without file share):
   *    returns `"unsupported"` so the caller can fall back to save/download. */
  async function shareExportFile(
    bytes: Uint8Array,
    filename: string,
    mimeType: string,
    titleForShare: string
  ): Promise<"shared" | "cancelled" | "unsupported" | "failed"> {
    const nativeShare =
      isTauri() &&
      (isAndroid() || /Windows|Macintosh|Mac OS X/i.test(navigator.userAgent));
    if (nativeShare) {
      try {
        const path = await invoke<string>("write_share_file", {
          filename,
          bytes: Array.from(bytes),
        });
        await invoke("plugin:sharekit|share_file", {
          url: path,
          mimeType,
          title: titleForShare,
        });
        toast.success("Shared");
        return "shared";
      } catch (err) {
        const message = String(err);
        if (/cancel/i.test(message)) return "cancelled";
        if (/unsupported platform|not found/i.test(message)) return "unsupported";
        toast.error(`Could not share: ${message}`);
        return "failed";
      }
    }

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      try {
        const file = new File([bytes as BlobPart], filename, { type: mimeType });
        const data: ShareData = { files: [file], title: titleForShare };
        if (typeof navigator.canShare === "function" && !navigator.canShare(data)) {
          return "unsupported";
        }
        await navigator.share(data);
        return "shared";
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
        // Text-only Web Share implementations reject `files`; treat as
        // unsupported so the caller still saves the export.
        return "unsupported";
      }
    }
    return "unsupported";
  }

  async function sharePdf(mode: PreviewMode) {
    const bytes = buildSongPdf(title, tempo, style, structure, mode, notationStyle, fontSize);
    const outcome = await shareExportFile(
      bytes,
      `${shareBaseName()}.pdf`,
      "application/pdf",
      title.trim() || "Untitled song"
    );
    if (outcome === "unsupported") {
      toast.info("Sharing isn't available here — saving the file instead");
      await savePdf(mode);
    }
  }

  async function shareHtml(mode: PreviewMode) {
    const html = buildSongHtml(title, tempo, style, structure, mode, notationStyle, fontSize);
    const bytes = new TextEncoder().encode(html);
    const outcome = await shareExportFile(
      bytes,
      `${shareBaseName()}.html`,
      "text/html",
      title.trim() || "Untitled song"
    );
    if (outcome === "unsupported") {
      toast.info("Sharing isn't available here — saving the file instead");
      await saveHtml(mode);
    }
  }

  /** Developer-only: dumps the current draft as plain, readable JSON (the
   *  same shape `.sn` files decode into) rather than the compressed/XOR'd
   *  on-disk format — useful for inspecting or diffing a song's raw data. */
  async function exportJson() {
    const json = serializeSongFile(title, tempo, style, structure);
    const bytes = new TextEncoder().encode(json);

    if (!isTauri()) {
      downloadBytes(bytes, `${baseName}.json`, "application/json");
      toast.success("JSON downloaded");
      return;
    }

    try {
      const path = await save({
        defaultPath: `${baseName}.json`,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!path) return; // user cancelled
      await writeFile(path, bytes);
      toast.success("JSON exported");
    } catch (err) {
      toast.error(`Could not export JSON: ${String(err)}`);
    }
  }

  /** Dev-only: batch-recovers `.sn` files saved by the pre-migration
   *  XOR'd format (see `legacy-sn-migration.ts`), re-saving each in the
   *  current key-less format so `decodeSongFile` can read it going forward.
   *  Lets the picker select multiple files so a whole song library can be
   *  migrated in one pass — the intended use is on Android, where this is
   *  the only way to reach files the desktop migration can't touch. Each
   *  file is decoded, re-encoded, and written straight back to its own
   *  path (no separate destination to pick) — this overwrites the
   *  original bytes, which is the point, but is worth knowing if you
   *  haven't backed the files up elsewhere first. */
  async function migrateLegacySongs() {
    const extensions = isAndroid() ? ["json", "application/octet-stream"] : ["sn", "json"];
    const selected = await open({ multiple: true, filters: [{ name: "Song", extensions }] });
    if (!selected) return; // user cancelled
    const paths = Array.isArray(selected) ? selected : [selected];

    let migrated = 0;
    let skipped = 0;
    const failed: string[] = [];

    for (const path of paths) {
      try {
        const bytes = await readSongBytes(path);
        const legacy = await decodeLegacyXorSongFile(bytes);
        if (!legacy) {
          // Not the old XOR'd format — already readable as-is (current
          // format, or one of decodeSongFile's other legacy fallbacks).
          // Confirm it's genuinely readable rather than silently skipping
          // a file nothing can open.
          await decodeSongFile(bytes);
          skipped++;
          continue;
        }
        const newBytes = await encodeSongFile(
          legacy.title,
          legacy.tempo,
          legacy.style,
          legacy.structure
        );
        if (isAndroid()) {
          await writeFile(path, newBytes);
        } else {
          await invoke("write_song_file", { path, bytes: Array.from(newBytes) });
        }
        migrated++;
      } catch {
        failed.push(path);
      }
    }

    if (migrated) toast.success(`Migrated ${migrated} song${migrated === 1 ? "" : "s"}`);
    if (skipped) toast.info(`${skipped} file${skipped === 1 ? "" : "s"} already up to date`);
    if (failed.length) {
      toast.error(`Could not migrate: ${failed.map(recentFileDisplayName).join(", ")}`);
    }
    if (!migrated && !skipped && !failed.length) {
      toast.info("No files selected");
    }
  }

  async function copyPreviewText(mode: PreviewMode) {
    const text = buildPreviewText(structure, mode, notationStyle);
    if (!text) {
      toast.error("Nothing to copy yet");
      return;
    }
    try {
      if (isTauri()) {
        await writeText(text);
      } else {
        await navigator.clipboard.writeText(text);
      }
      toast.success("Preview copied");
    } catch (err) {
      toast.error(`Could not copy: ${String(err)}`);
    }
  }

  async function applyLoadedSong(path: string, bytes: Uint8Array) {
    const parsed = await decodeSongFile(bytes);
    // One atomic store action rather than a run of setters: separate setTitle/
    // setStyle/setStructure calls would each record an undo step, letting the
    // user "undo" back into a half-loaded song. `loadSong` also clears the
    // history, since undoing across a file open isn't meaningful.
    loadSong({
      title: parsed.title,
      tempo: parsed.tempo,
      style: parsed.style,
      structure: parsed.structure,
      nextSectionId: nextIdFor(parsed.structure),
      currentFilePath: path,
      savedSnapshot: serializeSongFile(
        parsed.title,
        parsed.tempo,
        parsed.style,
        parsed.structure
      ),
    });
    rememberRecent(path);
    toast.success("Song opened");
  }

  /** Loads a song from a path/URI, whether it came from the Open… dialog or
   *  the desktop Recents menu. On Android `path` is a `content://` URI, only
   *  resolvable via the fs plugin's content:// support; everywhere else this
   *  reads straight through Rust so it works regardless of whether a dialog
   *  granted fs-plugin scope for this path in the current session — see
   *  read_song_file's doc comment in src-tauri/src/lib.rs. */
  async function loadSongFromPath(path: string) {
    try {
      const bytes = await readSongBytes(path);
      await applyLoadedSong(path, bytes);
    } catch (err) {
      toast.error(`Could not open song: ${String(err)}`);
    }
  }

  async function openFile() {
    if (!isTauri()) {
      const file = await pickBrowserFile(".sn,.json");
      if (!file) return; // user cancelled
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        await applyLoadedSong(file.name, bytes);
      } catch (err) {
        toast.error(`Could not open song: ${String(err)}`);
      }
      return;
    }

    // Android resolves each "extension" to a MIME type via MimeTypeMap and
    // drops any it can't map — "sn" isn't a registered extension, so it
    // silently disappears from the filter, leaving only .json selectable.
    // "application/octet-stream" is passed through as-is (it contains a
    // slash) and matches the generic type Android reports for .sn files.
    const extensions = isAndroid()
      ? ["json", "application/octet-stream"]
      : ["sn", "json"];
    const selected = await open({
      multiple: false,
      filters: [{ name: "Song", extensions }],
    });
    if (!selected) return; // user cancelled
    await loadSongFromPath(selected as string);
  }

  function newSong() {
    resetDraft();
    toast.success("New song created");
  }

  return {
    isDirty,
    isDevMode,
    supportPromptOpen: supportPrompt.promptOpen,
    dismissSupportPrompt: supportPrompt.dismissPrompt,
    saveSong,
    saveSongAs,
    savePdf,
    saveHtml,
    sharePdf,
    shareHtml,
    exportJson,
    migrateLegacySongs,
    copyPreviewText,
    loadSongFromPath,
    getRecentFiles,
    clearRecentFiles,
    readSongTitle,
    openFile,
    newSong,
  };
}
