import { Box3, Group, type Object3D, Vector3 } from "three";

export type Footprint = { width: number; depth: number };

// req: terrain.render
/**
 * The model in a group scaled evenly so its plan bounds fit the footprint (width across x,
 * depth along z), touching on at least one axis, centred on the origin, its bottom at 0.
 */
export function fitToFootprint(model: Object3D, footprint: Footprint): Group {
  const fitted = new Group();
  fitted.add(model);
  const bounds = new Box3().setFromObject(fitted, true);
  const size = bounds.getSize(new Vector3());
  const centre = bounds.getCenter(new Vector3());
  const scale = Math.min(footprint.width / size.x, footprint.depth / size.z);
  if (!Number.isFinite(scale)) {
    return fitted;
  }
  fitted.scale.setScalar(scale);
  fitted.position.set(-centre.x * scale, -bounds.min.y * scale, -centre.z * scale);
  return fitted;
}
