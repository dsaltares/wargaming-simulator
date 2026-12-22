import { type GameId, gameOf } from "@wargaming/core/model/game-id.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { type FormEvent, useId, useState } from "react";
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
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { PACK_ORDER, PACKS } from "#/logic/packs/index.ts";

type NewGameDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The game shown now, whose pack the "Game" list starts at. */
  getState: () => GameState;
  /** Starts a new game of the chosen pack. */
  onCreate: (game: GameId) => void;
};

// req: pack.new-dialog
/** The "New game" dialog: which pack the new game is of, started by "Create". */
export function NewGameDialog({ open, onOpenChange, getState, onCreate }: NewGameDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-sm"
        // The dialog is closed before Escape reaches the window, whose stand keys would deselect.
        onEscapeKeyDown={(event) => event.stopPropagation()}
      >
        <NewGameForm
          initial={gameOf(getState())}
          onCreate={(game) => {
            onOpenChange(false);
            onCreate(game);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// The content unmounts when the dialog closes, so each opening starts on the current pack.
function NewGameForm({ initial, onCreate }: { initial: GameId; onCreate: (game: GameId) => void }) {
  const [game, setGame] = useState(initial);
  const id = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onCreate(game);
  };
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>New game</DialogTitle>
        <DialogDescription>Choose the game to start.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-2">
        <Label htmlFor={id}>Game</Label>
        <Select value={game} onValueChange={(next) => setGame(next as GameId)}>
          <SelectTrigger id={id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PACK_ORDER.map((pack) => (
              <SelectItem key={pack} value={pack}>
                {PACKS[pack].name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit">Create</Button>
      </DialogFooter>
    </form>
  );
}
