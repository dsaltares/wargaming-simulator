import { type GameId, gameOf } from "@wargaming/core/model/game-id.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { type FormEvent, useId, useState } from "react";
import { Button } from "#/components/ui/button.tsx";
import { Checkbox } from "#/components/ui/checkbox.tsx";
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
import { terrainCardsOffered } from "#/logic/triumph/terrain-cards.ts";

type NewGameDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The game shown now, whose pack the "Game" list starts at. */
  getState: () => GameState;
  /** Starts a new game of the chosen pack, then opens the "Set up battle" wizard if `setUpBattle`. */
  onCreate: (game: GameId, setUpBattle: boolean) => void;
};

type Create = NewGameDialogProps["onCreate"];

// req: pack.new-dialog, pack.new-dialog-setup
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
          onCreate={(game, setUpBattle) => {
            onOpenChange(false);
            onCreate(game, setUpBattle);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// The content unmounts when the dialog closes, so each opening starts on the current pack, checked.
function NewGameForm({ initial, onCreate }: { initial: GameId; onCreate: Create }) {
  const [game, setGame] = useState(initial);
  const [setUpBattle, setSetUpBattle] = useState(true);
  const offered = terrainCardsOffered(game);
  const id = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onCreate(game, offered && setUpBattle);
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
      {offered && <SetUpBattleField checked={setUpBattle} onChange={setSetUpBattle} />}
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

// req: pack.new-dialog-setup
function SetUpBattleField(props: { checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={props.checked}
        onCheckedChange={(state) => props.onChange(state === true)}
      />
      <Label htmlFor={id}>Set up the battle</Label>
    </div>
  );
}
