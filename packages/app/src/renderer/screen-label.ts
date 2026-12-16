import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { type Camera, Vector3 } from "three";
import { toThree } from "./three-mapping.ts";

const projected = new Vector3();

/** Centres a DOM label over the screen point showing a table point. */
export function placeOver(
  element: HTMLElement,
  at: PlanePoint,
  canvas: HTMLCanvasElement,
  camera: Camera,
): void {
  camera.updateMatrixWorld();
  projected.set(...toThree(at)).project(camera);
  const { width, height } = canvas.getBoundingClientRect();
  const x = ((projected.x + 1) / 2) * width;
  const y = ((1 - projected.y) / 2) * height;
  element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
}
