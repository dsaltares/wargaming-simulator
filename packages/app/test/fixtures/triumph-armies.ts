import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { standAt, unitOf } from "@wargaming/core/test/fixtures.ts";
import type { Army } from "@wargaming/core/triumph/army.ts";

const BASE = { shape: "rect", width: 40, depth: 15 } as const;
const CAMP_BASE = { shape: "rect", width: 80, depth: 40 } as const;

function id(prefix: string, index: number): string {
  return `${prefix}${String(index).padStart(21 - prefix.length, "0")}`;
}

function unitFor(index: number, stand: Stand, seat: 1 | 2, name = "Spear"): Unit {
  const unit = unitOf(id("U", index), [stand.id], undefined, name);
  return seat === 1 ? unit : { ...unit, player: seat };
}

// req: army.import-replaces
/** "Ann" with 11 stands in reserve, 3 troop stands and a camp on the table; "Bo" with one stand, on it. */
export function annAndBo(): GameState {
  const troops = [0, 1, 2].map((index) => ({
    ...standAt(id("S", index), BASE, 200 + index * 100, 300),
    troop: { type: "spear" as const },
  }));
  const camp: Stand = { ...standAt(id("C", 0), CAMP_BASE, 900, 300), camp: "camp" };
  const bo: Stand = { ...standAt(id("B", 0), BASE, 600, -300), troop: { type: "knights" } };
  const reserve: Army["offTable"] = Array.from({ length: 11 }, (_, index) => ({
    id: id("R", index),
    place: "reserve",
    troop: { type: "spear" },
  }));
  return {
    table: { width: 1829, depth: 1219, mat: "grass" },
    terrain: [],
    stands: [...troops, camp, bo],
    units: [
      ...troops.map((stand, index) => unitFor(index, stand, 1)),
      unitFor(3, camp, 1, "Camp"),
      unitFor(4, bo, 2, "Knights"),
    ],
    rolls: [],
    players: [
      { seat: 1, name: "Ann", colour: "red" },
      { seat: 2, name: "Bo", colour: "blue" },
    ],
    armies: [{ seat: 1, list: { name: "Ur", cards: [] }, offTable: reserve }],
    game: "triumph",
  };
}

// req: army.lost-import
/** "Ann" with 9 stands in reserve, one on the table, two lost and a lost camp; "Bo" with nothing. */
export function annWithLosses(): GameState {
  const onTable: Stand = { ...standAt(id("S", 0), BASE, 200, 300), troop: { type: "spear" } };
  const reserve: Army["offTable"] = Array.from({ length: 9 }, (_, index) => ({
    id: id("R", index),
    place: "reserve",
    troop: { type: "spear" },
  }));
  const lost: Army["offTable"] = [0, 1].map((index) => ({
    id: id("L", index),
    place: "lost",
    troop: { type: "horde" },
  }));
  return {
    ...annAndBo(),
    stands: [onTable],
    units: [unitFor(0, onTable, 1)],
    armies: [
      {
        seat: 1,
        list: { name: "Ur", cards: [] },
        offTable: [...reserve, ...lost],
        lostCamps: [{ id: id("K", 0), camp: "fortified-camp" }],
      },
    ],
  };
}
