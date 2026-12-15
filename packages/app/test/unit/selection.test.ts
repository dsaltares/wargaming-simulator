import { describe, expect, it } from "vitest";
import {
  NOTHING_SELECTED,
  reduceSelection,
  type Selection,
  type SelectionEvent,
} from "../../src/logic/selection.ts";

function click(standId: string | null, shift = false): SelectionEvent {
  return { type: "click", standId, shift };
}

/** The selection after each event in turn. */
function steps(start: Selection, ...events: SelectionEvent[]): Selection[] {
  const seen: Selection[] = [];
  let selection = start;
  for (const event of events) {
    selection = reduceSelection(selection, event);
    seen.push(selection);
  }
  return seen;
}

describe("reduceSelection", () => {
  it("[select.click#select] a click makes the stand the only selected one", () => {
    expect(reduceSelection(["B"], click("A"))).toEqual(["A"]);
  });

  it("[select.click#select] clicking the only selected stand keeps the same selection", () => {
    const selection: Selection = ["A"];
    expect(reduceSelection(selection, click("A"))).toBe(selection);
  });

  it("[select.click#empty] a click on empty table clears the selection", () => {
    expect(reduceSelection(["A", "B"], click(null))).toEqual([]);
  });

  it("[select.click#escape] Escape clears the selection", () => {
    expect(reduceSelection(["A"], { type: "escape" })).toEqual([]);
  });

  it("[select.click#escape] Escape with nothing selected keeps the same selection", () => {
    expect(reduceSelection(NOTHING_SELECTED, { type: "escape" })).toBe(NOTHING_SELECTED);
  });

  it("[select.toggle#add-remove] Shift+click adds and removes, in selection order", () => {
    expect(
      steps(NOTHING_SELECTED, click("A"), click("B", true), click("C", true), click("A", true)),
    ).toEqual([["A"], ["A", "B"], ["A", "B", "C"], ["B", "C"]]);
  });

  it("[select.toggle#empty] Shift+click on empty table leaves the selection", () => {
    const selection: Selection = ["A"];
    expect(reduceSelection(selection, click(null, true))).toBe(selection);
  });

  it("[select.highlight#removed] prunes stands the game no longer has", () => {
    expect(reduceSelection(["A", "B"], { type: "pruned", stateIds: ["B", "C"] })).toEqual(["B"]);
  });

  it("[select.highlight#removed] keeps the same selection when every stand remains", () => {
    const selection: Selection = ["A", "B"];
    expect(reduceSelection(selection, { type: "pruned", stateIds: ["A", "B"] })).toBe(selection);
  });

  it("selects only an added stand", () => {
    expect(reduceSelection(["A", "B"], { type: "added", standId: "C" })).toEqual(["C"]);
  });
});
