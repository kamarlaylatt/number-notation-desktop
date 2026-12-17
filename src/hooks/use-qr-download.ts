import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { toast } from "sonner";

import { isTauri } from "@/lib/platform";

/** Fetches a remote QR image (the backend's CORS-enabled proxy route) and
 *  saves it to disk.
 *
 *  Browser: a blob URL + `<a download>` (same mechanism as
 *  `use-song-file-io.ts`'s `downloadBytes`).
 *  Tauri (desktop + Android): the native Save dialog + `writeFile`, because
 *  blob `<a download>` does nothing inside the Android WebView. The fetch
 *  itself is cross-origin and goes through the API host already allowed by
 *  `connect-src`/CORS — R2's public URL has no CORS headers, so it can't be
 *  fetched directly from the webview. */
export function useQrDownload() {
  return async function downloadQr(url: string, filename: string): Promise<void> {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Request failed (${response.status})`);
      }
      const blob = await response.blob();
      const bytes = new Uint8Array(await blob.arrayBuffer());

      if (isTauri()) {
        const extension = filename.split(".").pop()?.toLowerCase() || "png";
        const path = await save({
          defaultPath: filename,
          filters: [{ name: "Image", extensions: [extension] }],
        });
        if (!path) return; // user cancelled
        await writeFile(path, bytes);
        toast.success("QR code saved");
        return;
      }

      const objectUrl = URL.createObjectURL(
        new Blob([bytes], { type: blob.type || "application/octet-stream" })
      );
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      toast.success("QR code downloaded");
    } catch (err) {
      toast.error(`Couldn't download the QR code: ${String(err)}`);
    }
  };
}
