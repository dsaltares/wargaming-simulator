import { describe, expect, it } from "vitest";
import { campRow } from "#/logic/triumph/camp-row.ts";

describe("campRow", () => {
  it("[camp.add#sized] is one skirmish unit named after the kind, its stand the camp at (0, 0) facing 0", () => {
    const { units, terrain, looseTokens } = campRow({
      camp: "fortified-camp",
      width: 150,
      depth: 40,
      player: 1,
    });
    expect(terrain).toEqual([]);
    expect(looseTokens).toEqual([]);
    expect(units).toHaveLength(1);
    const [{ unit, stands }] = units as [(typeof units)[number]];
    expect(unit).not.toHaveProperty("player");
    expect(unit).toMatchObject({
      name: "Fortified Camp",
      formation: { type: "skirmish", chain: 25, spread: 229 },
      standIds: [stands[0]?.id],
    });
    expect(stands).toEqual([
      {
        id: stands[0]?.id,
        base: { shape: "rect", width: 150, depth: 40 },
        position: { x: 0, y: 0 },
        facing: 0,
        camp: "fortified-camp",
      },
    ]);
  });

  it("[player.add-field#triumph] belongs to the chosen player", () => {
    const { units } = campRow({ camp: "camp", width: 80, depth: 40, player: 2 });
    expect(units.map(({ unit }) => unit.player)).toEqual([2]);
  });
});
