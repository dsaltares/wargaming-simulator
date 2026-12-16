import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import type { Command } from "#/commands/command.ts";
import type { Base } from "#/model/base.ts";
import { GameStateSchema, type Stand } from "#/model/game-state.ts";
import { standsOverlap } from "#/model/overlap.ts";
import type { Formation, Unit } from "#/model/unit.ts";
import {
  monsterUnit,
  NEW_GAME_STAND_ID,
  NEW_GAME_UNIT_ID,
  newGame,
  okState,
  rejectedCode,
  standAt as stand,
  unitOf,
} from "./fixtures.ts";

const SPEARMEN = "SpearmenXXXXXXXXXXXXX";
const S1 = "S1XXXXXXXXXXXXXXXXXXX";
const S2 = "S2XXXXXXXXXXXXXXXXXXX";
const S3 = "S3XXXXXXXXXXXXXXXXXXX";
const SMALL: Base = { shape: "rect", width: 20, depth: 20 };
const ROUND: Base = { shape: "round", diameter: 25 };
const TWO_FILES: Formation = { type: "close-order", files: 2 };

function add(unit: Unit, stands: Stand[]): Command {
  return { type: "unit.add", args: { unit, stands } };
}

function regiment(): { unit: Unit; stands: Stand[] } {
  return {
    unit: unitOf(SPEARMEN, [S1, S2, S3], TWO_FILES, "Spearmen"),
    stands: [stand(S1, SMALL, 100, 100), stand(S2, SMALL, 120, 100), stand(S3, SMALL, 100, 80)],
  };
}

/** A one-stand skirmish unit at (300, 0). */
function loneUnit(overrides: Partial<Unit> = {}, standOverrides: Partial<Stand> = {}) {
  const added = { ...stand(S1, ROUND, 300), ...standOverrides };
  return add({ ...unitOf(SPEARMEN, [added.id]), ...overrides }, [added]);
}

describe("unit.add", () => {
  it("[state.add-unit#regiment] appends the regiment's stands and the unit, exactly as given", () => {
    const s0 = newGame();
    const { unit, stands } = regiment();

    const s1 = okState(applyCommand(s0, add(unit, stands)));

    expect(s1.stands).toHaveLength(4);
    expect(s1.stands[0]).toBe(s0.stands[0]);
    expect(s1.stands.slice(1)).toEqual(stands);
    expect(s1.units).toHaveLength(2);
    expect(s1.units[0]).toBe(s0.units[0]);
    expect(s1.units[1]).toEqual({
      id: SPEARMEN,
      name: "Spearmen",
      formation: { type: "close-order", files: 2 },
      standIds: [S1, S2, S3],
    });
    expect(decodeJson(GameStateSchema, encodeJson(GameStateSchema, s1))).toEqual({
      ok: true,
      value: s1,
    });
  });

  it("fails with invalid-stand-list when the stands don't match the unit's standIds", () => {
    const { unit, stands } = regiment();
    const [first, second, third] = stands as [Stand, Stand, Stand];

    expect(rejectedCode(newGame(), add(unit, [first, third, second]))).toBe("invalid-stand-list");
    expect(rejectedCode(newGame(), add(unit, [first, second]))).toBe("invalid-stand-list");
    expect(rejectedCode(newGame(), add({ ...unit, standIds: [] }, []))).toBe("invalid-stand-list");
  });

  it.each([
    ["the unit ID of a unit in the game", { id: NEW_GAME_UNIT_ID }, {}],
    ["the unit ID of a stand in the game", { id: NEW_GAME_STAND_ID }, {}],
    ["the stand's ID for the unit", { id: S1 }, {}],
  ])("fails with duplicate-id on %s", (_label, unit, added) => {
    expect(rejectedCode(newGame(), loneUnit(unit, added))).toBe("duplicate-id");
  });

  it("fails with duplicate-id on a stand ID already in the game", () => {
    const added = stand(NEW_GAME_STAND_ID, ROUND, 300);
    const command = add(unitOf(SPEARMEN, [added.id]), [added]);

    expect(rejectedCode(newGame(), command)).toBe("duplicate-id");
  });

  it.each(["", " Unit", "Unit\t", "x".repeat(41)])("fails with invalid-name on %j", (name) => {
    expect(rejectedCode(newGame(), loneUnit({ name }))).toBe("invalid-name");
  });

  it.each<[string, Formation]>([
    ["a spread below the chain", { type: "skirmish", chain: 50, spread: 40 }],
    ["no files", { type: "close-order", files: 0 }],
    ["a fractional chain", { type: "skirmish", chain: 2.5, spread: 40 }],
  ])("fails with invalid-formation on %s", (_label, formation) => {
    expect(rejectedCode(newGame(), loneUnit({ formation }))).toBe("invalid-formation");
  });

  it.each<[string, Partial<Stand>, string]>([
    ["a zero width", { base: { shape: "rect", width: 0, depth: 25 } }, "invalid-base"],
    ["a fractional x", { position: { x: 300.5, y: 0 } }, "invalid-position"],
    ["a NaN y", { position: { x: 300, y: Number.NaN } }, "invalid-position"],
    ["facing 3600", { facing: 3600 }, "invalid-facing"],
    ["a centre past the east edge", { position: { x: 905, y: 0 } }, "off-table"],
    ["a base on the new game's stand", { position: { x: 20, y: 0 } }, "stand-overlap"],
  ])("fails on %s", (_label, added, code) => {
    expect(rejectedCode(newGame(), loneUnit({}, added))).toBe(code);
  });

  it("fails with stand-overlap when two stands of a new skirmish unit overlap", () => {
    const stands = [stand(S1, ROUND, 300), stand(S2, ROUND, 320)];
    const command = add(unitOf(SPEARMEN, [S1, S2]), stands);

    expect(rejectedCode(newGame(), command)).toBe("stand-overlap");
  });

  it("does not judge stands of a new close-order unit against each other", () => {
    // Slot 1 of a block turned 45°, rounded to (314, -14), crosses slot 0 by about 0.2 mm.
    const stands = [stand(S1, SMALL, 300, 0, 450), stand(S2, SMALL, 314, -14, 450)];
    const command = add(unitOf(SPEARMEN, [S1, S2], TWO_FILES), stands);

    expect(standsOverlap(stands[0] as Stand, stands[1] as Stand)).toBe(true);
    expect(okState(applyCommand(newGame(), command)).stands).toHaveLength(3);
  });

  it("[state.add-unit-errors#mismatch] fails on swapped stands, then on a stand off its slot", () => {
    const s0 = newGame();
    const { unit, stands } = regiment();
    const [first, second, third] = stands as [Stand, Stand, Stand];
    const offSlot = { ...second, position: { x: 121, y: 100 } };

    expect(rejectedCode(s0, add(unit, [first, third, second]))).toBe("invalid-stand-list");
    expect(rejectedCode(s0, add(unit, [first, offSlot, third]))).toBe("formation-mismatch");
    expect(s0.units).toHaveLength(1);
  });

  it("[state.add-unit-errors#overlap] fails with stand-overlap on the new game's stand", () => {
    const s0 = newGame();
    const { unit } = regiment();
    const stands = [stand(S1, SMALL, 20, 0), stand(S2, SMALL, 40, 0), stand(S3, SMALL, 20, -20)];

    expect(rejectedCode(s0, add(unit, stands))).toBe("stand-overlap");
    expect(s0.stands).toHaveLength(1);
  });

  it("[state.add-unit-errors#codes] fails on name, formation, a used stand ID and a misfit base", () => {
    const s0 = newGame();
    const mixed = [
      stand(S1, { shape: "rect", width: 25, depth: 25 }, 300),
      stand(S2, { shape: "rect", width: 30, depth: 30 }, 328),
    ];

    expect(rejectedCode(s0, loneUnit({ name: "" }))).toBe("invalid-name");
    expect(
      rejectedCode(s0, loneUnit({ formation: { type: "skirmish", chain: 50, spread: 40 } })),
    ).toBe("invalid-formation");
    expect(rejectedCode(s0, loneUnit({}, { id: NEW_GAME_STAND_ID }))).toBe("duplicate-id");
    expect(rejectedCode(s0, add(unitOf(SPEARMEN, [S1, S2], TWO_FILES), mixed))).toBe("base-misfit");
    expect(s0.units).toHaveLength(1);
  });

  it("adds a close-order unit with a 40 mm stand among 20 mm stands, packed", () => {
    const { units, ...monster } = monsterUnit();
    const [unit] = units as [Unit];
    const stands = monster.stands.map((s) => ({
      ...s,
      position: { ...s.position, x: s.position.x + 300 },
    }));

    const s1 = okState(applyCommand(newGame(), add(unit, stands)));

    expect(s1.stands.slice(1)).toEqual(stands);
  });

  it("fails with formation-mismatch on a stand turned away from slot 0", () => {
    const { unit, stands } = regiment();
    const [first, second, third] = stands as [Stand, Stand, Stand];

    expect(rejectedCode(newGame(), add(unit, [first, second, { ...third, facing: 10 }]))).toBe(
      "formation-mismatch",
    );
  });

  it("checks the stands, then IDs, name, formation, each stand's fields, and placement", () => {
    const bad = { name: "", formation: { type: "close-order", files: 0 } as const };
    const offTable = { position: { x: 905, y: 0 }, facing: 3600 };

    expect(rejectedCode(newGame(), add({ ...unitOf(NEW_GAME_UNIT_ID, [S2]), ...bad }, []))).toBe(
      "invalid-stand-list",
    );
    expect(rejectedCode(newGame(), loneUnit({ ...bad, id: NEW_GAME_UNIT_ID }))).toBe(
      "duplicate-id",
    );
    expect(rejectedCode(newGame(), loneUnit(bad, offTable))).toBe("invalid-name");
    expect(rejectedCode(newGame(), loneUnit({ formation: bad.formation }, offTable))).toBe(
      "invalid-formation",
    );
    expect(rejectedCode(newGame(), loneUnit({}, offTable))).toBe("invalid-facing");
  });
});
