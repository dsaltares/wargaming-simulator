import { useState } from "react";

/** The game's result dialogs, each opened with the players shown then. */
export type ResultDialog = "finish" | "concede";

export type OpenResultDialog = (dialog: ResultDialog, players: readonly string[]) => void;

// req: result.finish
// req: result.concede
// req: result.server
// req: result.menu
/**
 * "Finish game" and "Concede" keep the players they opened with, and stay open while what opened them changes,
 * even if that shows other players or the game finished by someone else.
 */
export function useResultDialog() {
  const [opened, setOpened] = useState<ResultDialog | null>(null);
  // Kept after closing, so the dialog doesn't change while it fades out.
  const [players, setPlayers] = useState<readonly string[]>([]);
  const propsOf = (dialog: ResultDialog) => ({
    players,
    open: opened === dialog,
    onOpenChange: (open: boolean) => {
      if (!open) {
        setOpened(null);
      }
    },
  });
  const start: OpenResultDialog = (dialog, shown) => {
    setPlayers([...shown]);
    setOpened(dialog);
  };
  return { start, propsOf };
}
