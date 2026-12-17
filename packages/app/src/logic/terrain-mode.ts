import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { MeasureEvent } from "./measure.ts";
import type { SelectionEvent } from "./selection.ts";

/** A path being drawn: its centre line's points so far, in mm. */
export type PathDraw = { points: readonly PlanePoint[] };

/** Terrain mode, the selected pieces in the order they were selected, and a path being drawn. */
export type TerrainView = {
  mode: boolean;
  selection: readonly EntityId[];
  drawing: PathDraw | null;
};

export const TERRAIN_OFF: TerrainView = { mode: false, selection: [], drawing: null };

/** The stores switching terrain mode touches. */
export type TerrainModeStores = {
  terrain: { getTerrain(): TerrainView; setTerrain(view: TerrainView): void };
  selection: { dispatch(event: SelectionEvent): void };
  measure: { dispatch(event: MeasureEvent): void };
};

// req: terrain-mode.switch
/**
 * Turns terrain mode on, clearing the stand selection and turning measure mode off, or off,
 * clearing the terrain selection and cancelling a path drawing.
 */
export function switchTerrainMode(stores: TerrainModeStores, on: boolean): void {
  const { terrain, selection, measure } = stores;
  const view = terrain.getTerrain();
  if (view.mode === on) {
    return;
  }
  if (on) {
    terrain.setTerrain({ ...view, mode: true });
    selection.dispatch({ type: "cleared" });
    measure.dispatch({ type: "off" });
  } else {
    terrain.setTerrain(TERRAIN_OFF);
  }
}
