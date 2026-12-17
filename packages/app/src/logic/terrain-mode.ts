import type { TerrainView } from "#/renderer/terrain-store.ts";
import type { MeasureEvent } from "./measure.ts";
import type { SelectionEvent } from "./selection.ts";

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
    terrain.setTerrain({ mode: false, selection: [], drawing: null });
  }
}
