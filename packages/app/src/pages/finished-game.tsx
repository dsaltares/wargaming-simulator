import type { ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { type FinishedGame, finishedDetailsOf } from "#/logic/finished-game.ts";
import { tablePathOf } from "#/logic/table-access.ts";
import { RemoveGameDialog } from "./remove-game-dialog.tsx";
import { ReopenGameDialog } from "./reopen-game-dialog.tsx";

/** Which of the page's dialogs is open. */
export type FinishedDialog = "reopen" | "remove" | null;

type FinishedGameProps = {
  game: FinishedGame;
  status: ReactNode;
  dialog: FinishedDialog;
  onDialogChange: (dialog: FinishedDialog) => void;
};

// req: result.page
// req: result.reopen
// req: result.remove
export function FinishedGameShown({ game, status, dialog, onDialogChange }: FinishedGameProps) {
  const details = finishedDetailsOf(game);
  const openWhen = (which: Exclude<FinishedDialog, null>) => ({
    open: dialog === which,
    onOpenChange: (open: boolean) => onDialogChange(open ? which : null),
  });
  return (
    <>
      <h1 className="text-2xl font-semibold wrap-anywhere">{details.name}</h1>
      {status}
      <p className="text-muted-foreground">{details.pack}</p>
      <p className="text-lg font-medium wrap-anywhere">{details.result}</p>
      <p className="text-muted-foreground text-sm wrap-anywhere">{details.finished}</p>
      <ul aria-label="Players" className="grid gap-1 wrap-anywhere">
        {details.players.map((player) => (
          <li key={player.position}>{player.name}</li>
        ))}
      </ul>
      <div className="flex flex-wrap items-start justify-center gap-3">
        <Button asChild>
          <Link to={tablePathOf(game.id)}>Open table</Link>
        </Button>
        <ReopenGameDialog id={game.id} {...openWhen("reopen")} />
        <RemoveGameDialog game={game} {...openWhen("remove")} />
      </div>
    </>
  );
}
