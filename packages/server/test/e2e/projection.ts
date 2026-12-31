import type { Page } from "playwright";
import { type CameraParams, readCamera } from "./browser.ts";

/** The app's vertical field of view in degrees (`camera.model`). */
const FIELD_OF_VIEW = 45;
const RADIANS = Math.PI / 180;

type Vec3 = { x: number; y: number; z: number };
type Rect = { x: number; y: number; width: number; height: number };

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const normalise = (a: Vec3): Vec3 => {
  const length = Math.sqrt(dot(a, a));
  return { x: a.x / length, y: a.y / length, z: a.z / length };
};

/** Where the camera sits for its parameters, in table coordinates with z up (`camera.model`). */
function eyeOf({ focus, distance, yaw, pitch }: CameraParams): Vec3 {
  const back = distance * Math.sin(pitch * RADIANS);
  return {
    x: focus.x - Math.sin(yaw * RADIANS) * back,
    y: focus.y - Math.cos(yaw * RADIANS) * back,
    z: distance * Math.cos(pitch * RADIANS),
  };
}

/** The page pixel showing a table point, for a perspective camera looking at the focus. */
export function screenPointOf(
  camera: CameraParams,
  canvas: Rect,
  point: { x: number; y: number },
): { x: number; y: number } {
  const eye = eyeOf(camera);
  const forward = normalise(sub({ ...camera.focus, z: 0 }, eye));
  const right = normalise(cross(forward, { x: 0, y: 0, z: 1 }));
  const up = cross(right, forward);
  const offset = sub({ ...point, z: 0 }, eye);
  const depth = dot(offset, forward);
  const halfHeight = Math.tan((FIELD_OF_VIEW / 2) * RADIANS);
  const ndcX = dot(offset, right) / (depth * halfHeight * (canvas.width / canvas.height));
  const ndcY = dot(offset, up) / (depth * halfHeight);
  return {
    x: canvas.x + ((ndcX + 1) / 2) * canvas.width,
    y: canvas.y + ((1 - ndcY) / 2) * canvas.height,
  };
}

/** Drags the stand at table point `from` to `to` with the mouse. */
export async function dragStand(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  const canvas = await page.getByRole("main", { name: "3D view" }).locator("canvas").boundingBox();
  if (canvas === null) {
    throw new Error("The 3D view has no canvas box");
  }
  const camera = await readCamera(page);
  const start = screenPointOf(camera, canvas, from);
  const end = screenPointOf(camera, canvas, to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 10 });
  await page.mouse.up();
}
