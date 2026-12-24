import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { standAt, unitOf } from "@wargaming/core/test/fixtures.ts";
import { reserveOf } from "@wargaming/core/triumph/army.ts";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { type BuilderList, readBuilderList } from "#/logic/triumph/builder-list.ts";
import { armyImportCommand } from "#/logic/triumph/import-list.ts";
import { troopBase } from "#/logic/triumph/troops.ts";
import SAMPLE from "#test/fixtures/triumph-army-builder/list.en.json.txt?raw";

export function counter(prefix: string): () => string {
  let next = 0;
  return () => `${prefix}${String(next++).padStart(21 - prefix.length, "0")}`;
}

export function sampleList(): BuilderList {
  const result = readBuilderList(SAMPLE);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.list;
}

/** A new Triumph! game. */
export function newTriumphGame(): GameState {
  return newGameFor(PACKS.triumph, counter("id"));
}

/** The `army.import` of the sample list for "Player 1". */
export function importSample(): Command {
  return armyImportCommand(1, sampleList(), counter("S"));
}

/** The `army.place` putting "Player 1"'s first stand in reserve, the general, on the table at (0, 0). */
export function placeGeneral(game: GameState): Command {
  const [general] = reserveOf(game, 1);
  if (general === undefined) {
    throw new Error("no stand in reserve");
  }
  const stand = { ...standAt(general.id, troopBase(general.troop.type), 0), troop: general.troop };
  const unit = unitOf("U".repeat(21), [stand.id], undefined, "Chariots");
  return { type: "army.place", args: { units: [{ unit, stands: [stand] }] } };
}
