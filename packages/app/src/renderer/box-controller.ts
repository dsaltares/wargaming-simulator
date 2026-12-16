import type { GameStore } from "@wargaming/core/game-store.ts";
import {
  type BoxEvent,
  type BoxState,
  boxedEvent,
  IDLE_BOX,
  reduceBox,
} from "#/logic/box-select.ts";
import type { ScreenPoint } from "#/logic/camera-input.ts";
import { reduceSelection } from "#/logic/selection.ts";
import type { Picker } from "./picker.ts";
import { drawSelectionBox, type SelectionBoxCorners } from "./selection-box.tsx";
import type { SelectionStore } from "./selection-store.ts";

export type BoxController = {
  /** Starts a box when the press is over the table plane; returns whether it did. */
  press(point: ScreenPoint, modifiers: { shift: boolean; alt: boolean }): boolean;
  move(point: ScreenPoint | null): void;
  release(): void;
  cancel(): void;
  /** Once per frame, after the camera: pins the pressed corner to its table point and redraws. */
  frame(): void;
  /** Whether a box is pressed, moved or not. */
  active(): boolean;
  /** Whether a box has moved: from then on it owns the pointer and the keys. */
  busy(): boolean;
  dispose(): void;
};

export type BoxControllerOptions = {
  store: GameStore;
  selection: SelectionStore;
  picker: Picker;
  invalidate: () => void;
  /** The `selection-box` element, or null before it mounts. */
  element: () => HTMLElement | null;
};

function sameCorners(a: SelectionBoxCorners | null, b: SelectionBoxCorners | null): boolean {
  return (
    a === b ||
    (a !== null &&
      b !== null &&
      a.corner.x === b.corner.x &&
      a.corner.y === b.corner.y &&
      a.pointer.x === b.pointer.x &&
      a.pointer.y === b.pointer.y)
  );
}

// req: select.box, select.box-catch, select.box-preview, drag.empty-table
export function createBoxController(options: BoxControllerOptions): BoxController {
  const { store, selection, picker, invalidate, element } = options;
  let state: BoxState = IDLE_BOX;
  let shown: SelectionBoxCorners | null = null;

  const draw = (box: SelectionBoxCorners | null) => {
    if (!sameCorners(box, shown)) {
      shown = box;
      drawSelectionBox(element(), box);
    }
  };
  // req: select.box
  // Moves only ask for a frame, and the box is drawn there: the anchor is re-projected with the
  // camera's current pose, so a camera change alone moves the pressed corner.
  const redraw = () => {
    if (state.kind !== "boxing" || !state.moved) {
      draw(null);
      selection.preview(null);
      return;
    }
    const corner = picker.screenAt(state.anchor) ?? state.at;
    draw({ corner, pointer: state.pointer });
    // req: select.box-preview
    const boxed = boxedEvent(state, store.getState(), picker.screenAt);
    selection.preview(reduceSelection(selection.getSelection(), boxed));
  };
  const reduce = (event: BoxEvent) => {
    const result = reduceBox(state, event, store.getState(), picker.screenAt);
    state = result.state;
    if (result.select !== undefined) {
      selection.dispatch(result.select);
    }
  };
  const end = (event: BoxEvent) => {
    if (state.kind === "idle") {
      return;
    }
    reduce(event);
    redraw();
    invalidate();
  };
  return {
    press(point, { shift, alt }) {
      const anchor = picker.tableAt(point);
      if (anchor === null) {
        return false;
      }
      reduce({ type: "press", anchor, at: point, shift, alt });
      return true;
    },
    move(point) {
      if (state.kind === "boxing") {
        reduce({ type: "move", point });
        invalidate();
      }
    },
    release: () => end({ type: "release" }),
    cancel: () => end({ type: "escape" }),
    frame: redraw,
    active: () => state.kind === "boxing",
    busy: () => state.kind === "boxing" && state.moved,
    dispose() {
      state = IDLE_BOX;
      redraw();
    },
  };
}
