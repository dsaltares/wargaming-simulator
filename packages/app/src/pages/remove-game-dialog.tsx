import { Button } from "#/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "#/components/ui/dialog.tsx";
import { type FinishedGame, REMOVE_QUESTION, removeWarningOf } from "#/logic/finished-game.ts";
import { ConfirmFooter } from "./confirm-footer.tsx";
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
        <ConfirmFooter
          message={message}
          pending={pending}
          label="Remove"
          onConfirm={() => void confirm()}
        />
      </DialogContent>
    </Dialog>
  );
}
