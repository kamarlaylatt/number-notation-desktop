import {
  AlertDialog,
  AlertDialogPortal,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogDescription,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useOpenExternal } from "@/hooks/use-open-external";

interface Props {
  open: boolean;
  latestVersion: string;
  updateUrl?: string;
  message?: string;
}

/**
 * Shown only when `use-version-check.ts` reports `forceUpdate: true` — see
 * that hook's doc comment for why every other outcome (still current,
 * offline, unconfigured) renders nothing at all. Deliberately has no close
 * button and no `onOpenChange`, unlike `UnsavedChangesDialog`/
 * `ExportFormatDialog`: those let the user back out (Escape/outside click →
 * "cancel"), but a forced update has no cancel action, so there's nothing to
 * wire a dismiss to. Rendered from `App.tsx` rather than a page, since it can
 * interrupt any screen the app cold-starts into, not just the editor.
 */
export function VersionCheckDialog({ open, latestVersion, updateUrl, message }: Props) {
  const openExternal = useOpenExternal();

  return (
    <AlertDialog open={open}>
      <AlertDialogPortal>
        <AlertDialogPopup>
          <AlertDialogTitle>Update required</AlertDialogTitle>
          <AlertDialogDescription>
            {message?.trim() ||
              `Version ${latestVersion} is required to keep using Simple Notation.`}
          </AlertDialogDescription>
          {updateUrl && (
            <div className="mt-4 flex justify-end">
              <Button size="sm" onClick={() => void openExternal(updateUrl)}>
                Update
              </Button>
            </div>
          )}
        </AlertDialogPopup>
      </AlertDialogPortal>
    </AlertDialog>
  );
}
