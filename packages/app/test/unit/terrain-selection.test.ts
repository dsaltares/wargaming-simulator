import { describe, expect, it } from "vitest";
import { reduceTerrainSelection } from "#/logic/terrain-selection.ts";

const F = "field-F-0000000000000";
const R = "road-R-00000000000000";

describe("reduceTerrainSelection", () => {
  it("[terrain-select.click#topmost] a click selects only the piece, Shift+click adds it, empty table clears", () => {
    const clicked = reduceTerrainSelection([F], { type: "click", pieceId: R, shift: false });
    const added = reduceTerrainSelection(clicked, { type: "click", pieceId: F, shift: true });
    const cleared = reduceTerrainSelection(added, { type: "click", pieceId: null, shift: false });

    expect([clicked, added, cleared]).toEqual([[R], [R, F], []]);
  });

  it("[terrain-select.click#topmost] Shift+click removes a selected piece, and Shift on empty table clears too", () => {
    const removed = reduceTerrainSelection([R, F], { type: "click", pieceId: R, shift: true });
    const cleared = reduceTerrainSelection([F], { type: "click", pieceId: null, shift: true });

    expect(removed).toEqual([F]);
    expect(cleared).toEqual([]);
  });

  it("[terrain-select.click#topmost] keeps the same array when nothing changes", () => {
    const selection = [R];
    const empty: string[] = [];

    expect(reduceTerrainSelection(selection, { type: "click", pieceId: R, shift: false })).toBe(
      selection,
    );
    expect(reduceTerrainSelection(empty, { type: "click", pieceId: null, shift: false })).toBe(
      empty,
    );
    expect(reduceTerrainSelection(empty, { type: "cleared" })).toBe(empty);
    expect(reduceTerrainSelection(selection, { type: "all", pieceIds: [R] })).toBe(selection);
  });

  it("[terrain-select.click#topmost] Escape clears, and select all takes every piece in order", () => {
    expect(reduceTerrainSelection([R, F], { type: "cleared" })).toEqual([]);
    expect(reduceTerrainSelection([R], { type: "all", pieceIds: [F, R] })).toEqual([F, R]);
  });
});
