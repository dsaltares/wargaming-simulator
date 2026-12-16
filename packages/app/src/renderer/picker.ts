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
import { HANDLE_HIT_RADIUS, ROTATE_HANDLE_NAME } from "./rotate-handle.tsx";
import { STAND_PREFIX } from "./stand-mesh.tsx";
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

// req: drag.move, drag.cursor, rotate.drag, measure.ruler, select.box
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
    handleAt(point: ScreenPoint): boolean {
      const handle = scene.getObjectByName(ROTATE_HANDLE_NAME);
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
