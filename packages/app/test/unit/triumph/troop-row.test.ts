import { describe, expect, it } from "vitest";
import { troopRow } from "#/logic/triumph/troop-row.ts";

describe("troopRow", () => {
  it("[troop.add-place#row] lays the stands out touching, centred on (0, 0), facing 0", () => {
    const { units, terrain, looseTokens } = troopRow({ type: "spear", count: 4, general: false });
    expect([terrain, looseTokens]).toEqual([[], []]);
    expect(units.flatMap(({ stands }) => stands.map(({ position }) => position.x))).toEqual([
      -60, -20, 20, 60,
    ]);
    expect(units.flatMap(({ stands }) => stands.map(({ facing }) => facing))).toEqual([0, 0, 0, 0]);
  });

  it("[troop.add#row] makes one-stand skirmish units named after the type, the first the general", () => {
    const { units } = troopRow({ type: "spear", count: 3, general: true });
    expect(units.map(({ unit }) => [unit.name, unit.formation])).toEqual(
      Array(3).fill(["Spear", { type: "skirmish", chain: 25, spread: 229 }]),
    );
    expect(units.map(({ unit, stands }) => [unit.standIds, stands.map(({ id }) => id)])).toEqual(
      units.map(({ stands }) => [[stands[0]?.id], [stands[0]?.id]]),
    );
    expect(units.map(({ stands }) => stands[0]?.troop)).toEqual([
      { type: "spear", general: true },
      { type: "spear" },
      { type: "spear" },
    ]);
  });
});
