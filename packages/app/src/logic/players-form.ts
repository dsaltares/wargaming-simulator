import type { Command } from "@wargaming/core/commands/command.ts";
import type { PlayersSet } from "@wargaming/core/commands/players-set.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import {
  PLAYER_COLOURS,
  type Player,
  type PlayerColour,
  playersOf,
  seatOfUnit,
} from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { armyOf } from "@wargaming/core/triumph/army.ts";
import type { ArmyImport } from "@wargaming/core/triumph/army-import.ts";
import type { Faction } from "@wargaming/core/triumph/army-lists.ts";
import type { Pack } from "./packs/pack.ts";
import type { BuilderList } from "./triumph/builder-list.ts";
import { armyImportCommand } from "./triumph/import-list.ts";

// req: player.dialog-save, online.players
/**
 * What a "Save" of the players applies: the `players.set`, or null when the players didn't change,
 * then the imports that come with it. `shown` are the players it began from.
 */
export type PlayersSave = {
  shown: readonly Player[];
  players: PlayersSet["args"] | null;
  imports: readonly Command[];
};

export const NAME_LENGTH_ERROR = "Enter a name of 1 to 40 characters.";
export const NAME_TAKEN_ERROR = "Another player has this name.";
const MAX_NAME_LENGTH = 40;

/** A row of the dialog: its player, with Name as the text typed; fields it doesn't show are kept. */
export type PlayerRow = Player & {
  /** A list imported in the dialog, applied on "Save". */
  listImport?: BuilderList;
};

export type PlayersForm = {
  rows: readonly PlayerRow[];
  /** The pack's fewest and most players. */
  limits: Pack["players"];
};

export type PlayersFormEvent =
  | { type: "add" }
  | { type: "remove"; seat: Seat }
  | { type: "name"; seat: Seat; text: string }
  | { type: "colour"; seat: Seat; colour: PlayerColour }
  | { type: "faction"; seat: Seat; faction: Faction | undefined }
  | { type: "import"; seat: Seat; list: BuilderList };

// req: player.dialog
/** The game's players, one row each, in order. */
export function initialForm(game: GameState, pack: Pack): PlayersForm {
  return { rows: playersOf(game), limits: pack.players };
}

// req: player.dialog-add, player.dialog-colour, faction.field
export function reduceForm(form: PlayersForm, event: PlayersFormEvent): PlayersForm {
  switch (event.type) {
    case "add":
      return canAdd(form) ? { ...form, rows: [...form.rows, newRow(form.rows)] } : form;
    case "remove":
      return { ...form, rows: form.rows.filter(({ seat }) => seat !== event.seat) };
    case "name":
      return withRow(form, event.seat, (row) => ({ ...row, name: event.text }));
    case "colour":
      return withColour(form, event.seat, event.colour);
    case "faction":
      return withRow(form, event.seat, (row) => withFaction(row, event.faction));
    case "import":
      return withRow(form, event.seat, (row) => withListImport(row, event.list));
  }
}

// req: faction.field, army.players-dialog
/** The row with the list chosen; "No faction" removes the field. Another faction forgets the import. */
export function withFaction(row: PlayerRow, faction: Faction | undefined): PlayerRow {
  const { faction: _old, listImport, ...rest } = row;
  const kept = listImport !== undefined && listImport.faction === faction ? { listImport } : {};
  return faction === undefined ? rest : { ...rest, faction, ...kept };
}

// req: army.players-dialog
/** The row with the list's faction and the list, which replaces an earlier import. */
function withListImport(row: PlayerRow, list: BuilderList): PlayerRow {
  return { ...row, faction: list.faction, listImport: list };
}

// req: army.players-dialog
/** The name the row shows under Faction: its import's, or else its player's list's. */
export function rowListName(row: PlayerRow, game: GameState): string | undefined {
  return row.listImport?.name ?? armyOf(game, row.seat)?.list?.name;
}

function withRow(form: PlayersForm, seat: Seat, change: (row: PlayerRow) => PlayerRow) {
  return { ...form, rows: form.rows.map((row) => (row.seat === seat ? change(row) : row)) };
}

// req: player.dialog-colour
/** Gives the row the colour, and the row that had it this row's old colour. */
function withColour(form: PlayersForm, seat: Seat, colour: PlayerColour): PlayersForm {
  const old = form.rows.find((row) => row.seat === seat)?.colour;
  if (old === undefined) {
    return form;
  }
  const rows = form.rows.map((row) => {
    if (row.seat === seat) {
      return { ...row, colour };
    }
    return row.colour === colour ? { ...row, colour: old } : row;
  });
  return { ...form, rows };
}

// req: player.dialog-add
/** The lowest free seat, the first free colour, and the first "Player N" from the seat up no row is named. */
function newRow(rows: readonly PlayerRow[]): PlayerRow {
  const seats = new Set(rows.map((row) => row.seat));
  const colours = new Set(rows.map((row) => row.colour));
  const names = new Set(rows.map(({ name }) => name.trim()));
  const seat = firstFrom(1, (n) => !seats.has(n));
  const colour = PLAYER_COLOURS.find((each) => !colours.has(each)) ?? "red";
  const number = firstFrom(seat, (n) => !names.has(`Player ${n}`));
  return { seat, name: `Player ${number}`, colour };
}

function firstFrom(start: number, free: (n: number) => boolean): number {
  let n = start;
  while (!free(n)) {
    n++;
  }
  return n;
}

// req: player.dialog-add
/** Whether "Add player" is enabled: fewer rows than the pack's most players. */
export function canAdd(form: PlayersForm): boolean {
  return form.rows.length < form.limits.max;
}

// req: player.dialog-add
/** Whether a row's "Remove" is enabled: its player has no units, and there are rows to spare. */
export function canRemove(form: PlayersForm, unitCount: number): boolean {
  return unitCount === 0 && form.rows.length > form.limits.min;
}

// req: player.dialog
/** Whether "Add player" and "Remove" are shown: the pack's fewest and most players differ. */
export function changesCount(form: PlayersForm): boolean {
  return form.limits.min !== form.limits.max;
}

// req: player.dialog
/** How many units each seat's player has in the game. */
export function unitCounts(game: GameState): ReadonlyMap<Seat, number> {
  const counts = new Map<Seat, number>();
  for (const unit of game.units) {
    const seat = seatOfUnit(unit);
    counts.set(seat, (counts.get(seat) ?? 0) + 1);
  }
  return counts;
}

// req: player.dialog
export function unitCountText(count: number): string {
  if (count === 0) {
    return "No units";
  }
  return count === 1 ? "1 unit" : `${count} units`;
}

// req: player.dialog-names
/** Each row's message, in row order: a bad length, or a name an earlier row has. */
export function nameErrors(form: PlayersForm): readonly (string | undefined)[] {
  const earlier = new Set<string>();
  return form.rows.map(({ name }) => {
    const trimmed = name.trim();
    const taken = earlier.has(trimmed);
    earlier.add(trimmed);
    if (trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH) {
      return NAME_LENGTH_ERROR;
    }
    return taken ? NAME_TAKEN_ERROR : undefined;
  });
}

// req: player.dialog-names
/** Whether "Save" is enabled: no row shows a message. */
export function canSave(form: PlayersForm): boolean {
  return nameErrors(form).every((error) => error === undefined);
}

// req: player.dialog-save
/** The `players.set` args the form chooses, or null when it is invalid or changes nothing. */
export function playersCommand(form: PlayersForm, game: GameState): PlayersSet["args"] | null {
  if (!canSave(form)) {
    return null;
  }
  const players = form.rows.map(({ listImport: _list, ...row }) => ({
    ...row,
    name: row.name.trim(),
  }));
  return samePlayers(players, playersOf(game)) ? null : { players };
}

function samePlayers(a: readonly Player[], b: readonly Player[]): boolean {
  return (
    a.length === b.length &&
    a.every((player, index) => {
      const other = b[index];
      return (
        player.seat === other?.seat &&
        player.name === other.name &&
        player.colour === other.colour &&
        player.faction === other.faction
      );
    })
  );
}

// req: army.players-dialog
/** One `army.import` for each row with an import, in the rows' order, applied after the `players.set`. */
export function importCommands(form: PlayersForm, newId: () => EntityId): ArmyImport[] {
  return form.rows.flatMap(({ seat, listImport }) =>
    listImport === undefined ? [] : [armyImportCommand(seat, listImport, newId)],
  );
}
