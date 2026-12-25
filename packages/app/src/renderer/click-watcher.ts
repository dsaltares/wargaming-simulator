import type { GameStore } from "@wargaming/core/game-store.ts";
import { type ScreenPoint, samePixel } from "#/logic/camera-input.ts";
import { type LooseHit, type StandHit, unitHolding } from "#/logic/selection.ts";
import type { Modifiers } from "./drag-controller.ts";
import type { Picker } from "./picker.ts";
import type { SelectionStore } from "./selection-store.ts";

export type ClickWatcher = {
  press(point: ScreenPoint, modifiers: Modifiers): void;
  move(point: ScreenPoint | null): void;
  release(): void;
  forget(): void;
};

// req: select.click, loose.select
/**
 * The stand at a screen point and the unit holding it, else the loose token there, or null over
 * empty table: a stand wins over a token.
 */
function hitAt(picker: Picker, store: GameStore, point: ScreenPoint): StandHit | LooseHit | null {
  const standId = picker.standAt(point);
  if (standId === null) {
    const looseId = picker.looseAt(point);
    return looseId === null ? null : { looseId };
  }
  const unit = unitHolding(store.getState(), standId);
  return unit === undefined ? null : { standId, unitId: unit.id };
}

// req: select.click, select.toggle
/** A left press and release without moving is a click: it goes to the selection. */
export function createClickWatcher(
  picker: Picker,
  store: GameStore,
  selection: SelectionStore,
): ClickWatcher {
  let pressed: ({ at: ScreenPoint; hit: StandHit | LooseHit | null } & Modifiers) | null = null;
  return {
    press(point, modifiers) {
      pressed = { at: point, hit: hitAt(picker, store, point), ...modifiers };
    },
    move(point) {
      if (point === null || (pressed !== null && !samePixel(point, pressed.at))) {
        pressed = null;
      }
    },
    release() {
      if (pressed !== null) {
        const { hit, shift, alt } = pressed;
        pressed = null;
        selection.dispatch({ type: "click", hit, shift, alt });
      }
    },
    forget() {
      pressed = null;
    },
  };
}
