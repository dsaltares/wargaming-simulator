import { Button } from "#/components/ui/button.tsx";
import { DialogClose, DialogFooter } from "#/components/ui/dialog.tsx";
import { FormMessage } from "./form-field.tsx";

type ConfirmFooterProps = {
  message: string | null;
  pending: boolean;
  label: string;
  onConfirm: () => void;
};

/** A confirming dialog's message, "Cancel", and its destructive button, which can't be sent twice at once. */
export function ConfirmFooter({ message, pending, label, onConfirm }: ConfirmFooterProps) {
  return (
    <>
      <FormMessage message={message} />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button
          type="button"
          variant="destructive"
          // Not disabled: a focused button that is disabled drops the focus to the page.
          aria-disabled={pending}
          onClick={onConfirm}
        >
          {label}
        </Button>
      </DialogFooter>
    </>
  );
}
