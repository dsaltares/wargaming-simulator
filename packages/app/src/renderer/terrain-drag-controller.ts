import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { ZERO } from "@wargaming/core/model/vector.ts";
import type { Camera, Scene } from "three";
import type { ScreenPoint, TablePoint } from "#/logic/camera-input.ts";
import { type Held, NOTHING_HELD } from "#/logic/changed-entities.ts";
import {
  IDLE_TERRAIN_DRAG,
  reduceTerrainDrag,
  type TerrainDragEvent,
  type TerrainDragState,
} from "#/logic/terrain-drag.ts";
import type { AppliedStore } from "./applied-store.ts";
import { showCursor } from "./canvas-cursor.ts";
import type { HoverStore } from "./hover-store.ts";
import { type NamedObjects, namedObjects } from "./named-objects.ts";
import { type Picker, pointIn } from "./picker.ts";
import type { SnapStore } from "./snap-store.ts";
import { TERRAIN_HIGHLIGHT_PREFIX } from "./terrain/terrain-highlight.tsx";
import { TERRAIN_PREFIX } from "./terrain/terrain-layer.tsx";
import { piecesLive, type TerrainStore } from "./terrain-store.ts";
import { toThree } from "./three-mapping.ts";

export type TerrainInputOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  scene: Scene;
  /** Read at each press: no drag or turn starts while the game can't be changed. */
  store: AppliedStore;
  terrain: TerrainStore;
  hover: HoverStore;
  /** Whether snapping is on: read at each move, as the "Snap" toggle sets it. */
  snap: SnapStore;
  invalidate: () => void;
  /** Whether Space is held: a left press then pans the view, so it picks nothing. */
  spaceHeld: () => boolean;
  /** Tells the camera a drag that edge pans started (`active`) or ended. */
  edgeDrag: (active: boolean) => void;
};

export type Press = { at: ScreenPoint; pieceId: EntityId | null; shift: boolean };

// req: terrain-drag.cursor, path-draw.points
export type Cursor = "default" | "grab" | "grabbing" | "crosshair";

export function getTable(store: GameStore) {
  return store.getState().table;
}

type Preview = {
  /** Draws the dragged pieces and their outlines moved by the drag's offset, the rest in place. */
  draw(state: TerrainDragState): void;
};

// req: terrain-drag.move
// Each piece's group and outline hold table coordinates, so moving them by the offset is the preview.
function createPreview(scene: Scene, invalidate: () => void): Preview {
  let moved: readonly EntityId[] = [];
  const place = (objects: NamedObjects, id: EntityId, offset: Point) => {
    for (const prefix of [TERRAIN_PREFIX, TERRAIN_HIGHLIGHT_PREFIX]) {
      const object = objects.get(`${prefix}${id}`);
      const [x, y, z] = toThree(offset);
      if (object !== undefined && !object.position.equals({ x, y, z })) {
        object.position.set(x, y, z);
        invalidate();
      }
    }
  };
  return {
    draw(state) {
      const objects = namedObjects(scene);
      const pieceIds: readonly EntityId[] = state.kind === "dragging" ? state.pieceIds : [];
      const offset = state.kind === "dragging" ? state.offset : ZERO;
      for (const id of moved.filter((other) => !pieceIds.includes(other))) {
        place(objects, id, ZERO);
      }
      for (const id of pieceIds) {
        place(objects, id, offset);
      }
      moved = pieceIds;
    },
  };
}

export type DragController = {
  press(event: PointerEvent): void;
  move(point: ScreenPoint | null): void;
  release(): void;
  cancel(): void;
  /** Sets the cursor for what is under the pointer. */
  hover(): void;
  frame(): void;
  busy(): boolean;
  /** The pieces being dragged. */
  held(): Held;
  /** Another player changed the game: the preview follows it at the next frame. */
  gameChanged(): void;
};

// req: terrain-drag.cursor
function hoverCursor(picker: Picker, store: GameStore, pointer: ScreenPoint | null): Cursor {
  if (pointer === null) {
    return "default";
  }
  return picker.pieceAt(pointer, getTable(store)) === null ? "default" : "grab";
}

// req: terrain-drag.move
/** The press on the piece at a screen point, or null over empty table. */
function pressEvent(
  picker: Picker,
  store: GameStore,
  point: ScreenPoint,
  { shift }: { shift: boolean },
): TerrainDragEvent | null {
  const pieceId = picker.pieceAt(point, getTable(store));
  const grabbed = pieceId === null ? null : picker.tableAt(point);
  return pieceId === null || grabbed === null
    ? null
    : { type: "press", pieceId, point: grabbed, shift };
}

// req: terrain-drag.move, terrain-drag.cursor
export function createDragController(
  options: TerrainInputOptions,
  picker: Picker,
  turning: () => boolean,
): DragController {
  const { canvas, scene, store, terrain, invalidate } = options;
  const preview = createPreview(scene, invalidate);
  let state: TerrainDragState = IDLE_TERRAIN_DRAG;
  let pointer: ScreenPoint | null = null;
  let followed: TablePoint | null = null;
  const reduce = (event: TerrainDragEvent) => {
    const view = terrain.getState();
    const result = reduceTerrainDrag(state, event, store.getState(), view.selection);
    state = result.state;
    if (result.select !== undefined) {
      terrain.setTerrain({ ...view, selection: result.select });
    }
    invalidate();
    return result;
  };
  // req: terrain-drag.move, terrain-drag.edge, camera.edge-pan
  // Each frame too, so the pieces stay under the pointer while edge panning moves the camera.
  const follow = () => {
    const at = pointer === null || state.kind !== "dragging" ? null : picker.tableAt(pointer);
    if (at !== null && (followed === null || at.x !== followed.x || at.y !== followed.y)) {
      followed = at;
      reduce({ type: "move", point: at, snap: options.snap.getState() });
    }
  };
  // In other modes the cursor belongs to their edges; during a drag it stays `grabbing`.
  const hover = () => {
    if (piecesLive(terrain) && state.kind === "idle" && !turning()) {
      showCursor(canvas, hoverCursor(picker, store, pointer) satisfies Cursor);
    }
  };
  const end = (event: TerrainDragEvent) => {
    if (state.kind !== "dragging") {
      return;
    }
    const { command } = reduce(event);
    if (command !== undefined) {
      store.dispatch(command);
    }
    hover();
  };
  return {
    press(event) {
      pointer = pointIn(canvas, event);
      followed = null;
      const pressed = pressEvent(picker, store, pointer, { shift: event.shiftKey });
      if (pressed === null || reduce(pressed).state.kind !== "dragging") {
        return;
      }
      showCursor(canvas, "grabbing" satisfies Cursor);
      if (event.isTrusted) {
        // The release still arrives when it happens outside the view or the window.
        canvas.setPointerCapture(event.pointerId);
      }
    },
    move(point) {
      pointer = point;
      if (state.kind !== "dragging") {
        hover();
      } else {
        follow();
      }
    },
    release: () => end({ type: "release" }),
    cancel: () => end({ type: "cancel" }),
    hover,
    frame() {
      follow();
      preview.draw(state);
    },
    busy: () => state.kind === "dragging",
    // req: online.interrupt
    held: () => (state.kind === "dragging" ? { terrain: state.pieceIds } : NOTHING_HELD),
    gameChanged() {
      followed = null;
    },
  };
}
