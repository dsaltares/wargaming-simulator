import { describe, expect, it } from "vitest";
import type { TroopSpec } from "#/logic/triumph/troop-form.ts";
import { specTroops, troopRow } from "#/logic/triumph/troop-row.ts";

const specRow = (spec: TroopSpec) => troopRow(specTroops(spec), spec.player);

describe("troopRow", () => {
  it("[troop.add-place#row] lays the stands out touching, centred on (0, 0), facing 0", () => {
    const { units, terrain, looseTokens } = specRow({
      type: "spear",
      count: 4,
      general: false,
      player: 1,
    });
    expect([terrain, looseTokens]).toEqual([[], []]);
    expect(units.flatMap(({ stands }) => stands.map(({ position }) => position.x))).toEqual([
      -60, -20, 20, 60,
    ]);
    expect(units.flatMap(({ stands }) => stands.map(({ facing }) => facing))).toEqual([0, 0, 0, 0]);
  });

  it("[troop.add#row] makes one-stand skirmish units named after the type, the first the general", () => {
    const { units } = specRow({ type: "spear", count: 3, general: true, player: 1 });
    expect(units.map(({ unit }) => [unit.name, unit.formation])).toEqual(
      Array(3).fill(["Spear", { type: "skirmish", chain: 25, spread: 229 }]),
    );
    expect(units.map(({ unit, stands }) => [unit.standIds, stands.map(({ id }) => id)])).toEqual(
      units.map(({ stands }) => [[stands[0]?.id], [stands[0]?.id]]),
    );
    expect(units.filter(({ unit }) => "player" in unit)).toEqual([]);
    expect(units.map(({ stands }) => stands[0]?.troop)).toEqual([
      { type: "spear", general: true },
      { type: "spear" },
      { type: "spear" },
    ]);
  });

  it("[player.add-field#triumph] makes every unit the chosen player's", () => {
    const { units } = specRow({ type: "spear", count: 3, general: false, player: 2 });
    expect(units.map(({ unit }) => unit.player)).toEqual([2, 2, 2]);
  });
});
