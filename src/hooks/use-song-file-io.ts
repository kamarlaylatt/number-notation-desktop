import { useEffect, useMemo, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile } from "@tauri-apps/plugin-fs";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { buildPreviewText, type PreviewMode } from "@/lib/music";
import { buildSongPdf } from "@/lib/pdf-export";
import { isTauri } from "@/lib/platform";
import {
  decodeSongFile,
  encodeSongFile,
  nextIdFor,
  serializeSongFile,
} from "@/lib/song-file";
import { useEditorStore } from "@/store/editor-store";

/** Browser fallback for native save: triggers a normal file download. */
function downloadBytes(bytes: Uint8Array, filename: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Native save/open/export for the current draft. All Tauri file APIs live
 * here; paths only ever come from the dialog plugin (which grants fs scope
 * per picked path) or the recents menu.
 */
export function useSongFileIo() {
  const title = useEditorStore((s) => s.title);
  const tempo = useEditorStore((s) => s.tempo);
  const style = useEditorStore((s) => s.style);
  const structure = useEditorStore((s) => s.structure);
  const currentFilePath = useEditorStore((s) => s.currentFilePath);
  const savedSnapshot = useEditorStore((s) => s.savedSnapshot);
  const setTitle = useEditorStore((s) => s.setTitle);
  const setTempo = useEditorStore((s) => s.setTempo);
  const setStyle = useEditorStore((s) => s.setStyle);
  const setStructure = useEditorStore((s) => s.setStructure);
  const setNextSectionId = useEditorStore((s) => s.setNextSectionId);
  const setCurrentFilePath = useEditorStore((s) => s.setCurrentFilePath);
  const setSavedSnapshot = useEditorStore((s) => s.setSavedSnapshot);
  const resetDraft = useEditorStore((s) => s.resetDraft);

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

  async function writeSongTo(path: string) {
    // Keep the plain JSON string for dirty-tracking; the .sn bytes are
    // compressed + obfuscated on disk.
    const snapshot = serializeSongFile(title, tempo, style, structure);
    await writeFile(path, await encodeSongFile(title, tempo, style, structure));
    setCurrentFilePath(path);
    setSavedSnapshot(snapshot);
    rememberRecent(path);
    toast.success("Song saved");
  }

  /** Smart save: writes silently once a path is known. Returns whether it's
   *  now safe to proceed with a destructive action (false = cancelled/failed). */
  async function saveSong(): Promise<boolean> {
    try {
      if (currentFilePath) {
        try {
          await writeSongTo(currentFilePath);
          return true;
        } catch {
          // The remembered path may no longer be writable (e.g. an Android
          // content:// URI whose grant expired) — fall back to Save As.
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
    const bytes = buildSongPdf(title, style, structure, mode);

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

  async function copyPreviewText(mode: PreviewMode) {
    const text = buildPreviewText(structure, mode);
    if (!text) {
      toast.error("Nothing to copy yet");
      return;
    }
    try {
      await writeText(text);
      toast.success("Preview copied");
    } catch (err) {
      toast.error(`Could not copy: ${String(err)}`);
    }
  }

  async function applyLoadedSong(path: string, bytes: Uint8Array) {
    const parsed = await decodeSongFile(bytes);
    setTitle(parsed.title);
    setTempo(parsed.tempo);
    setStyle(parsed.style);
    setStructure(parsed.structure);
    setNextSectionId(nextIdFor(parsed.structure));
    setCurrentFilePath(path);
    setSavedSnapshot(
      serializeSongFile(parsed.title, parsed.tempo, parsed.style, parsed.structure)
    );
    rememberRecent(path);
    toast.success("Song opened");
  }

  async function loadSongFromPath(path: string) {
    try {
      const bytes = await readFile(path);
      await applyLoadedSong(path, bytes);
    } catch (err) {
      toast.error(`Could not open song: ${String(err)}`);
    }
  }

  /** Opens a path from the desktop "Recents" menu. Unlike `loadSongFromPath`
   *  (used by the Open… dialog), the path here was never picked through the
   *  dialog plugin in this session, so it carries no fs-plugin scope grant —
   *  see docs/ARCHITECTURE.md's File I/O section. Reads via the `read_song_file`
   *  Rust command instead, which isn't subject to that scope. */
  async function loadSongFromRecent(path: string) {
    try {
      const bytes = await invoke<number[]>("read_song_file", { path });
      await applyLoadedSong(path, new Uint8Array(bytes));
    } catch (err) {
      toast.error(`Could not open song: ${String(err)}`);
    }
  }

  async function openFile() {
    // Android resolves each "extension" to a MIME type via MimeTypeMap and
    // drops any it can't map — "sn" isn't a registered extension, so it
    // silently disappears from the filter, leaving only .json selectable.
    // "application/octet-stream" is passed through as-is (it contains a
    // slash) and matches the generic type Android reports for .sn files.
    const isAndroid = /android/i.test(navigator.userAgent);
    const extensions = isAndroid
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
    saveSong,
    saveSongAs,
    savePdf,
    exportJson,
    copyPreviewText,
    loadSongFromPath,
    loadSongFromRecent,
    openFile,
    newSong,
  };
}
