import { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";

export interface MenuEventHandlers {
  onNew: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onOpen: () => void;
  onExportPdf: () => void;
  onExportHtml: () => void;
  onSharePdf: () => void;
  onShareHtml: () => void;
  onExportJson: () => void;
  onMigrateLegacySongs: () => void;
  onOpenRecent: (path: string) => void;
  onOpenRecentSongs: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onAbout: () => void;
  onSupport: () => void;
  onFeedback: () => void;
}

/**
 * Wires the native "File" and "Edit" menu events to the given handlers.
 * Subscribes once and dispatches through a ref, so handlers always see fresh
 * state without re-subscribing on every render.
 */
export function useMenuEvents(handlers: MenuEventHandlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const unlistens = [
      listen("menu-new", () => handlersRef.current.onNew()),
      listen("menu-save", () => handlersRef.current.onSave()),
      listen("menu-save-as", () => handlersRef.current.onSaveAs()),
      listen("menu-open", () => handlersRef.current.onOpen()),
      listen("menu-export-pdf", () => handlersRef.current.onExportPdf()),
      listen("menu-export-html", () => handlersRef.current.onExportHtml()),
      listen("menu-share-pdf", () => handlersRef.current.onSharePdf()),
      listen("menu-share-html", () => handlersRef.current.onShareHtml()),
      listen("menu-export-json", () => handlersRef.current.onExportJson()),
      listen("menu-migrate-legacy-songs", () => handlersRef.current.onMigrateLegacySongs()),
      listen<string>("menu-open-recent", (event) =>
        handlersRef.current.onOpenRecent(event.payload)
      ),
      listen("menu-recent-songs", () => handlersRef.current.onOpenRecentSongs()),
      listen("menu-undo", () => handlersRef.current.onUndo()),
      listen("menu-redo", () => handlersRef.current.onRedo()),
      listen("menu-about", () => handlersRef.current.onAbout()),
      listen("menu-support", () => handlersRef.current.onSupport()),
      listen("menu-feedback", () => handlersRef.current.onFeedback()),
    ];
    return () => {
      // Unlisten once registration resolves, even if we unmounted first.
      unlistens.forEach((p) => p.then((unlisten) => unlisten()));
    };
  }, []);
}
