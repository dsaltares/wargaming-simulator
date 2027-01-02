import { Button } from "#/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "#/components/ui/dialog.tsx";
import { type FinishedGame, REMOVE_QUESTION, removeWarningOf } from "#/logic/finished-game.ts";
import { FormMessage } from "./form-field.tsx";
import { useLeaveGame } from "./leave-game-dialog.tsx";

type DialogProps = { game: FinishedGame; open: boolean; onOpenChange: (open: boolean) => void };

// req: result.remove
export function RemoveGameDialog({ game, open, onOpenChange }: DialogProps) {
  const { pending, message, confirm, clearMessage } = useLeaveGame(game.id, "/games/past");
  const changeOpen = (next: boolean) => {
    clearMessage();
    onOpenChange(next);
  };
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">Remove from my games</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{REMOVE_QUESTION}</DialogTitle>
          <DialogDescription>{removeWarningOf(game)}</DialogDescription>
        </DialogHeader>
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
            onClick={() => void confirm()}
          >
            Remove
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
