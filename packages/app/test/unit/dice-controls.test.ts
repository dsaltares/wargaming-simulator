import { describe, expect, it } from "vitest";
import {
  type ControlsAction,
  canAddDie,
  canRoll,
  controlsDice,
  type DiceControls,
  INITIAL_CONTROLS,
  reduceControls,
} from "#/logic/dice-controls.ts";

function apply(actions: ControlsAction[], state = INITIAL_CONTROLS): DiceControls {
  return actions.reduce(reduceControls, state);
}

function times(n: number, action: ControlsAction): ControlsAction[] {
  return Array.from({ length: n }, () => action);
}

describe("dice controls", () => {
  it("[dice.controls#roll] chosen dice come out D6, D3, Artillery, Scatter with the target", () => {
    const state = apply([
      { type: "more", kind: "scatter" },
      { type: "more", kind: "d6" },
      { type: "more", kind: "artillery" },
      { type: "more", kind: "d3" },
      { type: "more", kind: "d6" },
      { type: "target", target: 5 },
    ]);
    expect(controlsDice(state)).toEqual(["d6", "d6", "d6", "d3", "artillery", "scatter"]);
    expect(state.target).toBe(5);
    expect(canRoll(state)).toBe(true);
  });

  it("[dice.controls#roll] starts at one D6, none of the others, and no target", () => {
    expect(INITIAL_CONTROLS).toEqual({
      counts: { d6: 1, d3: 0, artillery: 0, scatter: 0 },
      target: null,
    });
    expect(controlsDice(INITIAL_CONTROLS)).toEqual(["d6"]);
  });

  it("[dice.controls#cap] no die is added past 50 in total, and one comes back after Fewer", () => {
    const at49 = apply(times(48, { type: "more", kind: "d6" }));
    expect(at49.counts.d6).toBe(49);
    expect(canAddDie(at49)).toBe(true);

    const full = apply([{ type: "more", kind: "artillery" }], at49);
    expect(full.counts).toEqual({ d6: 49, d3: 0, artillery: 1, scatter: 0 });
    expect(canAddDie(full)).toBe(false);
    expect(apply([{ type: "more", kind: "d3" }], full)).toBe(full);

    expect(canAddDie(apply([{ type: "fewer", kind: "d6" }], full))).toBe(true);
  });

  it("[dice.controls#empty] Fewer D6 at the start leaves no dice, and Roll can't be used", () => {
    const state = apply([{ type: "fewer", kind: "d6" }]);
    expect(state.counts).toEqual({ d6: 0, d3: 0, artillery: 0, scatter: 0 });
    expect(canRoll(state)).toBe(false);
    expect(controlsDice(state)).toEqual([]);
  });

  it("[dice.controls#empty] a count never goes below 0", () => {
    const state = apply([{ type: "fewer", kind: "d3" }]);
    expect(state).toBe(INITIAL_CONTROLS);
  });

  it("[pack.dice#reset] reset returns to one D6 and no target", () => {
    const state = apply([
      { type: "more", kind: "d6" },
      { type: "more", kind: "scatter" },
      { type: "target", target: 5 },
      { type: "reset" },
    ]);
    expect(state).toEqual(INITIAL_CONTROLS);
  });
});
