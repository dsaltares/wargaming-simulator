import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Base } from "#/model/base.ts";
import { inCoherency } from "#/model/coherency.ts";
import type { GameState, Stand } from "#/model/game-state.ts";
import type { Formation, Unit } from "#/model/unit.ts";
import { newGame, okState, standAt, tableWithUnits, unitOf } from "./fixtures.ts";

const ROUND: Base = { shape: "round", diameter: 25 };
const SKIRMISHERS = "SkirmishersXXXXXXXXXX";

function skirmishers(chain: number, spread: number, ...xs: number[]) {
  const stands: Stand[] = xs.map((x, index) => standAt(`S${index}`.padEnd(21, "X"), ROUND, x));
  const formation: Formation = { type: "skirmish", chain, spread };
  const unit: Unit = unitOf(
    SKIRMISHERS,
    stands.map(({ id }) => id),
    formation,
  );
  return { unit, stands };
}

function coherent(state: GameState, unit: Unit = state.units[0] as Unit): boolean {
  return inCoherency(unit, state.stands);
}

describe("inCoherency", () => {
  it("[state.coherency#in] a chain of stands 15 mm apart is in coherency", () => {
    expect(coherent(tableWithUnits(skirmishers(25, 229, 0, 40, 80)))).toBe(true);
  });

  it("[state.coherency#chain] a stand 55 mm from its nearest is out of coherency", () => {
    expect(coherent(tableWithUnits(skirmishers(25, 229, 0, 40, 120)))).toBe(false);
  });

  it("[state.coherency#spread] end stands 110 mm apart are out of coherency", () => {
    expect(coherent(tableWithUnits(skirmishers(25, 100, 0, 45, 90, 135)))).toBe(false);
  });

  it("[state.coherency#single] a new game's one-stand unit is in coherency", () => {
    expect(coherent(newGame())).toBe(true);
  });

  it("[state.coherency#not-enforced] moving a stand out of coherency succeeds", () => {
    const s0 = tableWithUnits(skirmishers(25, 229, 0, 40, 80));
    const third = s0.stands[2] as Stand;

    const s1 = okState(
      applyCommand(s0, { type: "stand.move", args: { standId: third.id, to: { x: 300, y: 0 } } }),
    );

    expect(s1.stands[2]?.position).toEqual({ x: 300, y: 0 });
    expect(coherent(s1)).toBe(false);
  });

  it("counts a distance within 0.01 mm of a limit as within it", () => {
    expect(coherent(tableWithUnits(skirmishers(15, 229, 0, 40.005)))).toBe(true);
    expect(coherent(tableWithUnits(skirmishers(15, 229, 0, 40.02)))).toBe(false);
    expect(coherent(tableWithUnits(skirmishers(15, 15, 0, 40.005)))).toBe(true);
    expect(coherent(tableWithUnits(skirmishers(15, 15, 0, 40.02)))).toBe(false);
  });

  it("keeps a close-order unit always in coherency", () => {
    const spread = skirmishers(25, 229, 0, 500);
    const unit = { ...spread.unit, formation: { type: "close-order", files: 2 } } as const;
    expect(inCoherency(unit, spread.stands)).toBe(true);
  });
});
