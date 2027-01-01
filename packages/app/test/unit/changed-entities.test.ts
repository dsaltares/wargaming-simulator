import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { unitId } from "@wargaming/core/test/fixtures.ts";
import {
  moveCommand,
  STAND_A,
  STAND_B,
  threeStands,
} from "@wargaming/core/test/shared-fixtures.ts";
import { describe, expect, it } from "vitest";
import { changedEntities, isNothingChanged } from "#/logic/changed-entities.ts";

function applied(state: GameState, command: Command): GameState {
  const result = applyCommand(state, command);
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.state;
}

describe("changed entities", () => {
  it("reports the stand a step moved, and not the stands it left as they were", () => {
    const before = threeStands();

    const changed = changedEntities(before, applied(before, moveCommand(STAND_A, 300)));

    expect([...changed.stands]).toEqual([STAND_A]);
    expect(isNothingChanged(changed)).toBe(false);
  });

  it("reports the stands of a removed unit", () => {
    const before = threeStands();
    const after = applied(before, { type: "units.remove", args: { unitIds: [unitId(1)] } });

    expect([...changedEntities(before, after).stands]).toEqual([STAND_B]);
  });

  it("reports nothing for the same state", () => {
    const state = threeStands();

    expect(isNothingChanged(changedEntities(state, state))).toBe(true);
  });
});
