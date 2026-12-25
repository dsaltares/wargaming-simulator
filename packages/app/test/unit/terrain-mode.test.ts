import { describe, expect, it } from "vitest";
import type { MeasureEvent } from "#/logic/measure.ts";
import type { SelectionEvent } from "#/logic/selection.ts";
import { switchTerrainMode, type TerrainView } from "#/logic/terrain-mode.ts";
import { createTerrainStore, TERRAIN_OFF } from "#/renderer/terrain-store.ts";

function stores(initial: TerrainView = TERRAIN_OFF) {
  const selectionEvents: SelectionEvent[] = [];
  const measureEvents: MeasureEvent[] = [];
  return {
    terrain: createTerrainStore(initial),
    selection: { dispatch: (event: SelectionEvent) => selectionEvents.push(event) },
    measure: { dispatch: (event: MeasureEvent) => measureEvents.push(event) },
    selectionEvents,
    measureEvents,
  };
}

describe("switchTerrainMode", () => {
  it("[terrain-mode.switch#measure] turning it on clears the stand selection and turns measure mode off", () => {
    const modes = stores();

    switchTerrainMode(modes, { on: true });

    expect(modes.terrain.getState().mode).toBe(true);
    expect(modes.selectionEvents).toEqual([{ type: "cleared" }]);
    expect(modes.measureEvents).toEqual([{ type: "off" }]);
  });

  it("[terrain-mode.switch#measure] turning it off clears the terrain selection and cancels a drawing", () => {
    const drawing = { kind: "river" as const, width: 102, points: [{ x: 0, y: 0 }] };
    const modes = stores({ mode: true, selection: ["wood-W-00000000000000"], drawing });

    switchTerrainMode(modes, { on: false });

    expect(modes.terrain.getState()).toEqual(TERRAIN_OFF);
    expect(modes.selectionEvents).toEqual([]);
    expect(modes.measureEvents).toEqual([]);
  });

  it("switching to the mode it is already in changes nothing", () => {
    const modes = stores();
    let changes = 0;
    modes.terrain.subscribe(() => {
      changes += 1;
    });

    switchTerrainMode(modes, { on: false });

    expect(changes).toBe(0);
    expect(modes.selectionEvents).toEqual([]);
    expect(modes.measureEvents).toEqual([]);
  });
});
