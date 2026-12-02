import {
  AlertDialog,
  AlertDialogPortal,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogDescription,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

interface Props {
  open: boolean;
  onDismiss: () => void;
  onGoToSupport: () => void;
}

/**
 * The recurring "support Simple Notation" dialog opened by
 * `useSupportPrompt` every random 10–20 saves (see `lib/support-prompt.ts`).
 *
 * It deliberately has no `onOpenChange`: Base UI's AlertDialog already blocks
 * outside clicks, and ignoring Escape keeps the prompt from being closed
 * before it's read. The only exits are the two explicit buttons; either one
 * acknowledges the cycle and starts the next 10–20-save countdown.
 *
 * It is rendered by `EditorPage`, not `App.tsx`, since saves only exist on the
 * editor screen. "Go to Support" navigates to `/support` and dismisses first
 * so the dialog can't reappear over the new page if the component remounts.
 */
export function SupportPromptDialog({
  open,
  onDismiss,
  onGoToSupport,
}: Props) {
  return (
    <AlertDialog open={open}>
      <AlertDialogPortal>
        <AlertDialogPopup>
          <AlertDialogTitle>Support Simple Notation</AlertDialogTitle>
          <AlertDialogDescription>
            Thanks for using Simple Notation! It's free and ad-free. If you'd like to
            help keep it that way, you can support its development on the Support page.
          </AlertDialogDescription>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={onDismiss}>
              Not now
            </Button>
            <Button size="sm" onClick={onGoToSupport}>
              Go to Support
            </Button>
          </div>
        </AlertDialogPopup>
      </AlertDialogPortal>
    </AlertDialog>
  );
}
