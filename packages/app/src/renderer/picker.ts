import type { EntityId } from "@wargaming/core/model/ids.ts";
import {
  type Camera,
  type Object3D,
  Plane,
  Raycaster,
  type Scene,
  Sphere,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { insideView, type ScreenPoint, type TablePoint } from "#/logic/camera-input.ts";
import { LOOSE_PREFIX } from "./loose-layer.tsx";
import { HANDLE_HIT_RADIUS } from "./rotate-handle.tsx";
import { STAND_PREFIX } from "./stand-mesh.tsx";
import { TERRAIN_PICK_PREFIX } from "./terrain/pick-proxy.tsx";
import { TERRAIN_PREFIX } from "./terrain/terrain-layer.tsx";
import { toThree } from "./three-mapping.ts";

const TABLE_PLANE = new Plane(new Vector3(0, 1, 0), 0);

function standIdOf(object: Object3D | null): EntityId | null {
  for (let node = object; node !== null; node = node.parent) {
    if (node.name.startsWith(STAND_PREFIX)) {
      return node.name.slice(STAND_PREFIX.length);
    }
  }
  return null;
}

function standObjects(scene: Scene, except: EntityId | undefined): Object3D[] {
  const skipped = except === undefined ? null : `${STAND_PREFIX}${except}`;
  return scene.children.filter(
    (child) => child.name.startsWith(STAND_PREFIX) && child.name !== skipped,
  );
}

// req: loose.select
/** The loose token whose disc lies later in the list among those hit. */
function latestLoose(hits: readonly { object: Object3D }[]): EntityId | null {
  let latest: Object3D | null = null;
  for (const { object } of hits) {
    if (latest === null || object.userData.index > latest.userData.index) {
      latest = object;
    }
  }
  return latest === null ? null : latest.name.slice(LOOSE_PREFIX.length);
}

function pickProxies(scene: Scene): Object3D[] {
  return scene.children.flatMap((child) => {
    if (!child.name.startsWith(TERRAIN_PREFIX)) {
      return [];
    }
    const id = child.name.slice(TERRAIN_PREFIX.length);
    return child.getObjectByName(`${TERRAIN_PICK_PREFIX}${id}`) ?? [];
  });
}

type TableSize = { width: number; depth: number };

// req: terrain.clip
function onTable({ x, z }: Vector3, { width, depth }: TableSize): boolean {
  return Math.abs(x) <= width / 2 && Math.abs(z) <= depth / 2;
}

// req: drag.move, drag.cursor, rotate.drag, measure.ruler, select.box, terrain-select.click
// req: loose.select
// req: terrain-turn.handle
export function createPicker(canvas: HTMLCanvasElement, camera: Camera, scene: Scene) {
  const raycaster = new Raycaster();
  const ndc = new Vector2();
  const hit = new Vector3();
  const clip = new Vector4();
  const handleSphere = new Sphere(new Vector3(), HANDLE_HIT_RADIUS);
  const aim = (point: ScreenPoint) => {
    const { width, height } = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    ndc.set((point.x / width) * 2 - 1, 1 - (point.y / height) * 2);
    raycaster.setFromCamera(ndc, camera);
  };
  return {
    /** The nearest stand under the point, looking through `except` (a dragged stand). */
    standAt(point: ScreenPoint, except?: EntityId): EntityId | null {
      aim(point);
      const [first] = raycaster.intersectObjects(standObjects(scene, except), true);
      return standIdOf(first?.object ?? null);
    },
    /** The loose token under the point, the latest in the list where discs overlap. */
    looseAt(point: ScreenPoint): EntityId | null {
      aim(point);
      const discs = scene.children.filter((child) => child.name.startsWith(LOOSE_PREFIX));
      return latestLoose(raycaster.intersectObjects(discs, false));
    },
    /** The piece drawn nearest the camera under the point, on the table; stands are looked through. */
    pieceAt(point: ScreenPoint, table: TableSize): EntityId | null {
      aim(point);
      const hits = raycaster.intersectObjects(pickProxies(scene), false);
      const nearest = hits.find((candidate) => onTable(candidate.point, table));
      return nearest === undefined ? null : nearest.object.name.slice(TERRAIN_PICK_PREFIX.length);
    },
    /** Whether the point is over the shown rotate handle named `name`. */
    handleAt(point: ScreenPoint, name: string): boolean {
      const handle = scene.getObjectByName(name);
      if (handle?.visible !== true) {
        return false;
      }
      aim(point);
      handle.getWorldPosition(handleSphere.center);
      return raycaster.ray.intersectsSphere(handleSphere);
    },
    tableAt(point: ScreenPoint): TablePoint | null {
      aim(point);
      const found = raycaster.ray.intersectPlane(TABLE_PLANE, hit);
      return found === null ? null : { x: found.x, y: -found.z };
    },
    /** The screen point showing a table point, or null when it is behind the camera. */
    screenAt(point: TablePoint): ScreenPoint | null {
      camera.updateMatrixWorld();
      clip
        .set(...toThree(point), 1)
        .applyMatrix4(camera.matrixWorldInverse)
        .applyMatrix4(camera.projectionMatrix);
      if (clip.w <= 0) {
        return null;
      }
      const { width, height } = canvas.getBoundingClientRect();
      return {
        x: ((clip.x / clip.w + 1) / 2) * width,
        y: ((1 - clip.y / clip.w) / 2) * height,
      };
    },
  };
}

export function pointIn(canvas: HTMLCanvasElement, event: MouseEvent): ScreenPoint {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

// Under pointer capture, moves keep arriving from outside the view.
export function viewPoint(canvas: HTMLCanvasElement, event: MouseEvent): ScreenPoint | null {
  const point = pointIn(canvas, event);
  const { width, height } = canvas.getBoundingClientRect();
  return insideView(point, { width, height }) ? point : null;
}

export type Picker = ReturnType<typeof createPicker>;
