import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog.tsx";
import { CONCEDE_EXPLAINED, CONCEDED, concedeQuestionOf } from "#/logic/concede.ts";
import { useUsername } from "./auth-context.tsx";
import { ConfirmFooter } from "./confirm-footer.tsx";
import { useFinishGame, useReturnFocus } from "./use-finish-game.ts";

type FormProps = { id: string; players: readonly string[]; close: () => void };

// req: result.concede
// req: result.server
/** Inside the dialog's content, so that each time it opens it starts without the last message. */
function ConcedeForm({ id, players, close }: FormProps) {
  const { pending, message, confirm } = useFinishGame(id, players, close);
  return (
    <ConfirmFooter
      message={message}
      pending={pending}
      label="Concede"
      onConfirm={() => void confirm(CONCEDED)}
    />
  );
}

type ConcedeDialogProps = {
  id: string;
  /** Both usernames when the dialog opened; the server compares them with its own. */
  players: readonly string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// req: result.concede
// req: result.server
/** Opened by the game's page or the table's menu; gives the focus back to whatever had it when it opened. */
export function ConcedeDialog({ id, players, open, onOpenChange }: ConcedeDialogProps) {
  const focus = useReturnFocus();
  const me = useUsername();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent {...focus}>
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">{concedeQuestionOf(players, me)}</DialogTitle>
          <DialogDescription>{CONCEDE_EXPLAINED}</DialogDescription>
        </DialogHeader>
        <ConcedeForm id={id} players={players} close={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
