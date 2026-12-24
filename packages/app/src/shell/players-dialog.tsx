import type { GameStore } from "@wargaming/core/game-store.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { PLAYER_COLOURS, type PlayerColour } from "@wargaming/core/model/players.ts";
import { nanoid } from "nanoid";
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
import { Input } from "#/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { PLAYER_COLOUR_CATALOG } from "#/logic/player-colours.ts";
import {
  canAdd,
  canRemove,
  canSave,
  changesCount,
  importCommands,
  initialForm,
  nameErrors,
  type PlayerRow,
  type PlayersFormEvent,
  playersCommand,
  reduceForm,
  rowListName,
  unitCounts,
  unitCountText,
} from "#/logic/players-form.ts";
import { replacesText } from "#/logic/triumph/import-list.ts";
import { packOf } from "#/renderer/pack-hooks.ts";
import { FactionField, FactionSummary } from "#/shell/triumph/faction-field.tsx";
import { ImportListButton } from "#/shell/triumph/import-list-dialog.tsx";

export type PlayersDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The game whose players the dialog sets. */
  store: GameStore;
};

// req: player.dialog
/** The "Players" dialog: a row per player, saved together as one `players.set` by "Save". */
export function PlayersDialog({ open, onOpenChange, store }: PlayersDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={packOf(store).factions ? "sm:max-w-3xl" : "sm:max-w-xl"}>
        <PlayersForm store={store} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

// req: player.dialog, player.dialog-save, army.players-dialog
function PlayersForm({ store, onClose }: { store: GameStore; onClose: () => void }) {
  const [game] = useState(() => store.getState());
  const [pack] = useState(() => packOf(store));
  const [form, setForm] = useState(() => initialForm(game, pack));
  const change = (event: PlayersFormEvent) => setForm((current) => reduceForm(current, event));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSave(form)) {
      return;
    }
    const args = playersCommand(form, store.getState());
    if (args !== null) {
      store.dispatch({ type: "players.set", args });
    }
    for (const command of importCommands(form, nanoid)) {
      store.dispatch(command);
    }
    onClose();
  };
  const counts = unitCounts(game);
  const errors = nameErrors(form);
  const editable = changesCount(form);
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Players</DialogTitle>
        <DialogDescription>
          {pack.factions
            ? "Name the players and choose their colours and factions."
            : "Name the players and choose their colours."}
        </DialogDescription>
      </DialogHeader>
      <ul aria-label="Players" className="-mx-1 grid max-h-[55vh] gap-3 overflow-y-auto px-1 py-1">
        {form.rows.map((row, index) => {
          const units = counts.get(row.seat) ?? 0;
          return (
            <PlayerRowFields
              key={row.seat}
              row={row}
              error={errors[index]}
              units={units}
              removable={editable ? canRemove(form, units) : undefined}
              game={pack.factions ? game : undefined}
              change={change}
            />
          );
        })}
      </ul>
      <DialogFooter className="sm:justify-between">
        {editable ? (
          <Button
            type="button"
            variant="outline"
            disabled={!canAdd(form)}
            onClick={() => change({ type: "add" })}
          >
            Add player
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={!canSave(form)}>
            Save
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}

type PlayerRowFieldsProps = {
  row: PlayerRow;
  error: string | undefined;
  units: number;
  /** Whether "Remove" is enabled; undefined when it is absent. */
  removable: boolean | undefined;
  /** The game when the pack has factions, so the row shows Faction and "Import list…". */
  game: GameState | undefined;
  change: (event: PlayersFormEvent) => void;
};

// req: player.dialog, player.dialog-add, player.dialog-names, faction.field, faction.summary
function PlayerRowFields({ row, error, units, removable, game, change }: PlayerRowFieldsProps) {
  const id = useId();
  const { seat } = row;
  return (
    <li className="grid gap-1">
      <div className="flex items-center gap-2">
        <Input
          aria-label="Name"
          className="min-w-0 flex-1"
          value={row.name}
          aria-invalid={error !== undefined}
          aria-describedby={error === undefined ? undefined : `${id}-error`}
          onChange={(event) => change({ type: "name", seat, text: event.target.value })}
        />
        <ColourField
          value={row.colour}
          onChange={(colour) => change({ type: "colour", seat, colour })}
        />
        {game === undefined ? null : <FactionFields row={row} game={game} change={change} />}
        <span className="w-16 shrink-0 text-muted-foreground text-sm">{unitCountText(units)}</span>
        {removable === undefined ? null : (
          <Button
            type="button"
            variant="outline"
            disabled={!removable}
            onClick={() => change({ type: "remove", seat })}
          >
            Remove
          </Button>
        )}
      </div>
      {error === undefined ? null : (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {error}
        </p>
      )}
      {game === undefined ? null : <ListLines row={row} game={game} />}
    </li>
  );
}

type FactionFieldsProps = {
  row: PlayerRow;
  game: GameState;
  change: (event: PlayersFormEvent) => void;
};

// req: faction.field, army.players-dialog
/** Faction, then "Import list…", which sets the row's Faction and keeps the list until "Save". */
function FactionFields({ row, game, change }: FactionFieldsProps) {
  const { seat } = row;
  const playerName = row.name.trim();
  return (
    <>
      <FactionField
        value={row.faction}
        onChange={(faction) => change({ type: "faction", seat, faction })}
      />
      <ImportListButton
        playerName={playerName}
        replaces={replacesText(game, seat, playerName)}
        onImport={(list) => change({ type: "import", seat, list })}
      />
    </>
  );
}

// req: faction.summary, army.players-dialog
/** "List: <list name>" for the row's import or its player's list, then the faction's summary. */
function ListLines({ row, game }: { row: PlayerRow; game: GameState }) {
  const listName = rowListName(row, game);
  return (
    <>
      {listName === undefined ? null : <p className="text-sm">List: {listName}</p>}
      <FactionSummary value={row.faction} />
    </>
  );
}

// req: player.dialog-colour
/** Colour: the eight player colours by name, in order, each with a swatch. */
function ColourField({
  value,
  onChange,
}: {
  value: PlayerColour;
  onChange: (colour: PlayerColour) => void;
}) {
  return (
    <Select
      value={value}
      onValueChange={(chosen) => {
        const colour = PLAYER_COLOURS.find((each) => each === chosen);
        if (colour !== undefined) {
          onChange(colour);
        }
      }}
    >
      <SelectTrigger aria-label="Colour" className="w-32 shrink-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PLAYER_COLOURS.map((colour) => (
          <SelectItem key={colour} value={colour}>
            <span
              aria-hidden="true"
              className="size-3 rounded-full border"
              style={{ backgroundColor: PLAYER_COLOUR_CATALOG[colour].value }}
            />
            {PLAYER_COLOUR_CATALOG[colour].name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
