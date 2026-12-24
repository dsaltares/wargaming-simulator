import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { seatOfUnit } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { armyOf, BATTLE_CARDS, halfPointsOf } from "@wargaming/core/triumph/army.ts";
import type { ArmyImport } from "@wargaming/core/triumph/army-import.ts";
import { armyList } from "@wargaming/core/triumph/army-lists.ts";
import { type BuilderList, type BuilderListError, readBuilderList } from "./builder-list.ts";
import { listLabel } from "./factions.ts";
import { pointsText } from "./points.ts";

// req: army.import-dialog
export const IMPORT_LIST_HELP =
  'In Triumph! Army Builder choose "Copy as text…", then "JSON", and paste it here.';

/** What the "Import list" dialog shows for the text in its field. */
export type ImportListView =
  | { kind: "empty" }
  | { kind: "error"; message: string }
  | {
      kind: "list";
      list: BuilderList;
      summary: string;
      factionLabel: string;
      unmatched: readonly string[];
    };

// req: army.import-dialog, army.import-errors
export function importListView(text: string): ImportListView {
  if (text.trim() === "") {
    return { kind: "empty" };
  }
  const result = readBuilderList(text);
  if (!result.ok) {
    return { kind: "error", message: importErrorMessage(result) };
  }
  const { list } = result;
  const faction = armyList(list.faction);
  return {
    kind: "list",
    list,
    summary: listSummaryText(list),
    factionLabel: faction === undefined ? list.faction : listLabel(faction),
    unmatched: list.unmatched.map(unmatchedText),
  };
}

// req: army.import-errors
export function importErrorMessage(error: BuilderListError): string {
  switch (error.error) {
    case "not-builder":
      return "This isn't a list from Triumph! Army Builder.";
    case "newer":
      return "This list is from a newer Triumph! Army Builder than this app knows.";
    case "fantasy":
      return "Only Triumph! lists can be imported, not Fantasy Triumph!.";
    case "unknown-faction":
      return `There is no faction for "${error.armyName}".`;
    case "unreadable":
      return "This list can't be read.";
    case "no-troops":
      return "This list has no troops.";
  }
}

function standsText(count: number): string {
  return count === 1 ? "1 stand" : `${count} stands`;
}

// req: army.import-dialog
/** "<list name>: <n> stands, <points>". */
export function listSummaryText({ name, troops }: BuilderList): string {
  const halfPoints = troops.reduce((sum, troop) => sum + halfPointsOf(troop), 0);
  return `${name}: ${standsText(troops.length)}, ${pointsText(halfPoints)}`;
}

function unmatchedText(code: BuilderList["unmatched"][number]): string {
  const name = BATTLE_CARDS.find((card) => card.code === code)?.name ?? code;
  return `"${name}" isn't counted in the points: its stands aren't clear.`;
}

// req: army.import-replaces
/** The warning for a player who has stands on or off the table, camps included; null when none. */
export function replacesText(game: GameState, seat: Seat, playerName: string): string | null {
  const onTable = game.units
    .filter((unit) => seatOfUnit(unit) === seat)
    .reduce((sum, { standIds }) => sum + standIds.length, 0);
  const all = onTable + (armyOf(game, seat)?.offTable.length ?? 0);
  if (all === 0) {
    return null;
  }
  return `This replaces ${playerName}'s army: ${standsText(all)}, ${onTable} of them on the table.`;
}

// req: army.players-dialog, army.wizard
/** The `army.import` giving the player the list, every stand with a new ID. */
export function armyImportCommand(
  seat: Seat,
  { name, cards, troops }: BuilderList,
  newId: () => EntityId,
): ArmyImport {
  return {
    type: "army.import",
    args: {
      seat,
      list: { name, cards },
      stands: troops.map((troop) => ({ id: newId(), troop })),
    },
  };
}
