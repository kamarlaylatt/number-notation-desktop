import {
  AlertDialog,
  AlertDialogPortal,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogDescription,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { DiscardChoice } from "@/hooks/use-unsaved-changes-guard";

interface Props {
  open: boolean;
  songTitle: string;
  onResolve: (choice: DiscardChoice) => void;
}

export default function UnsavedChangesDialog({ open, songTitle, onResolve }: Props) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onResolve("cancel");
      }}
    >
      <AlertDialogPortal>
        <AlertDialogPopup>
          <AlertDialogTitle>Unsaved changes</AlertDialogTitle>
          <AlertDialogDescription>
            Do you want to save changes to “{songTitle.trim() || "Untitled song"}” before
            continuing?
          </AlertDialogDescription>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => onResolve("cancel")}>
              Cancel
            </Button>
            <Button variant="outline" size="sm" onClick={() => onResolve("discard")}>
              Don't Save
            </Button>
            <Button size="sm" onClick={() => onResolve("save")}>
              Save
            </Button>
          </div>
        </AlertDialogPopup>
      </AlertDialogPortal>
    </AlertDialog>
  );
}
