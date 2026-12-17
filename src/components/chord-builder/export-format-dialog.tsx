import {
  AlertDialog,
  AlertDialogPortal,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogDescription,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { PREVIEW_MODES, type PreviewMode } from "@/lib/music";
import type { ExportAction } from "@/hooks/use-export-format-prompt";

interface Props {
  open: boolean;
  action: ExportAction;
  onResolve: (mode: PreviewMode | null) => void;
}

export default function ExportFormatDialog({ open, action, onResolve }: Props) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onResolve(null);
      }}
    >
      <AlertDialogPortal>
        <AlertDialogPopup>
          <AlertDialogTitle>Choose a format</AlertDialogTitle>
          <AlertDialogDescription>
            Which preview format do you want to ${
              action === "pdf"
                ? "export as PDF"
                : action === "html"
                  ? "export as HTML"
                  : action === "share-pdf"
                    ? "share as PDF"
                    : action === "share-html"
                      ? "share as HTML"
                      : "copy"
            }?
          </AlertDialogDescription>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {PREVIEW_MODES.map((m) => (
              <Button key={m.value} variant="outline" size="sm" onClick={() => onResolve(m.value)}>
                {m.label}
              </Button>
            ))}
          </div>
          <div className="mt-3 flex justify-end">
            <Button variant="outline" size="sm" onClick={() => onResolve(null)}>
              Cancel
            </Button>
          </div>
        </AlertDialogPopup>
      </AlertDialogPortal>
    </AlertDialog>
  );
}
