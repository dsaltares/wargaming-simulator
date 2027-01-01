import type { GameStore } from "@wargaming/core/game-store.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import type { Scene } from "three";
import type { ScreenPoint } from "#/logic/camera-input.ts";
import { type Held, NOTHING_HELD } from "#/logic/changed-entities.ts";
import {
  IDLE_LOOSE_DRAG,
  type LooseDragEvent,
  type LooseDragState,
  previewedTokens,
  reduceLooseDrag,
} from "#/logic/loose-drag.ts";
import { showCursor } from "./canvas-cursor.ts";
import type { DragStore } from "./drag-store.ts";
import { placeAt } from "./ground-pose.ts";
import { looseDiscName, looseDiscPose } from "./loose-layer.tsx";
import { type NamedObjects, namedObjects } from "./named-objects.ts";
import type { Picker } from "./picker.ts";
import type { SelectionStore } from "./selection-store.ts";

export type LooseDragController = {
  /** A press on the loose token at the point; whether it started a drag. */
  press(point: ScreenPoint, shift: boolean): boolean;
  move(point: ScreenPoint | null): void;
  release(): void;
  cancel(): void;
  frame(): void;
  busy(): boolean;
  /** The tokens being dragged. */
  held(): Held;
  /** Another player changed the game: the preview follows it at the next frame. */
  gameChanged(): void;
};

export type LooseDragOptions = {
  canvas: HTMLCanvasElement;
  scene: Scene;
  store: GameStore;
  selection: SelectionStore;
  dragStore: DragStore;
  picker: Picker;
  invalidate: () => void;
};

type Preview = {
  /** Draws the listed tokens where they are given, and every other one it moved back in place. */
  draw(tokens: readonly LooseToken[], game: GameState): void;
};

// req: loose.drag
// The selection ring is the disc's child, so moving the disc moves it too.
function createPreview(scene: Scene, invalidate: () => void): Preview {
  let moved: readonly EntityId[] = [];
  const place = (objects: NamedObjects, token: LooseToken, game: GameState) => {
    const disc = objects.get(looseDiscName(token.id));
    const index: unknown = disc?.userData.index;
    if (disc !== undefined && typeof index === "number") {
      if (placeAt(disc, looseDiscPose(game.terrain, token.position, index))) {
        invalidate();
      }
    }
  };
  return {
    draw(tokens, game) {
      const objects = namedObjects(scene);
      const drawn = new Set(tokens.map(({ id }) => id));
      const back = new Set(moved.filter((id) => !drawn.has(id)));
      for (const token of game.looseTokens ?? []) {
        if (back.has(token.id)) {
          place(objects, token, game);
        }
      }
      for (const token of tokens) {
        place(objects, token, game);
      }
      moved = [...drawn];
    },
  };
}

function samePoint(a: PlanePoint | null, b: PlanePoint | null): boolean {
  return a !== null && b !== null && a.x === b.x && a.y === b.y;
}

// req: loose.drag, drag.cursor, camera.edge-pan
export function createLooseDragController(options: LooseDragOptions): LooseDragController {
  const { canvas, scene, store, selection, dragStore, picker, invalidate } = options;
  const preview = createPreview(scene, invalidate);
  let state: LooseDragState = IDLE_LOOSE_DRAG;
  let pointer: ScreenPoint | null = null;
  let followed: PlanePoint | null = null;
  const reduce = (event: LooseDragEvent) => {
    const game = store.getState();
    const result = reduceLooseDrag(state, event, game, selection.getSelection());
    state = result.state;
    if (result.select !== undefined) {
      selection.dispatch(result.select);
    }
    const tokens = previewedTokens(state, game);
    dragStore.setLoose(tokens);
    preview.draw(tokens, game);
    return result;
  };
  // req: loose.drag, camera.edge-pan
  // Each frame too, so the tokens stay under the pointer while edge panning moves the camera.
  const follow = () => {
    const at = pointer === null || state.kind !== "dragging" ? null : picker.tableAt(pointer);
    if (at !== null && !samePoint(at, followed)) {
      followed = at;
      reduce({ type: "move", point: at });
    }
  };
  // Ending the drag draws the discs back where the game has them; a move then re-renders them.
  const end = (event: LooseDragEvent) => {
    if (state.kind !== "dragging") {
      return;
    }
    if (event.type === "release") {
      follow();
    }
    const { command } = reduce(event);
    if (command !== undefined) {
      store.dispatch(command);
    }
  };
  return {
    press(point, shift) {
      pointer = point;
      followed = null;
      const looseId = picker.looseAt(point);
      const grabbed = looseId === null ? null : picker.tableAt(point);
      if (looseId === null || grabbed === null) {
        return false;
      }
      if (reduce({ type: "press", looseId, point: grabbed, shift }).state.kind !== "dragging") {
        return false;
      }
      showCursor(canvas, "grabbing");
      return true;
    },
    move(point) {
      pointer = point;
      follow();
    },
    release: () => end({ type: "release" }),
    cancel: () => end({ type: "cancel" }),
    frame: follow,
    busy: () => state.kind === "dragging",
    // req: online.interrupt
    held: () => (state.kind === "dragging" ? { looseTokens: state.tokenIds } : NOTHING_HELD),
    gameChanged() {
      followed = null;
    },
  };
}
