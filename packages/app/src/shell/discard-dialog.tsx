import { Button } from "#/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog.tsx";

type DiscardDialogProps = {
  open: boolean;
  /** Goes on with the action that would replace the game. */
  onDiscard: () => void;
  /** Closes the dialog, leaving the game as it is. */
  onCancel: () => void;
};

// req: file.unsaved
/** "Discard unsaved changes?", asked before an unsaved game is replaced. */
export function DiscardDialog({ open, onDiscard, onCancel }: DiscardDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => next || onCancel()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Discard unsaved changes?</DialogTitle>
          <DialogDescription>The game has changes that haven't been saved.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button type="button" onClick={onDiscard}>
            Discard
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
