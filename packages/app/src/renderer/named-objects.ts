import type { Object3D, Scene } from "three";

export type NamedObjects = ReadonlyMap<string, Object3D>;

/** The scene's objects by name, from one walk; where a name repeats, the first in the scene. */
export function namedObjects(scene: Scene): NamedObjects {
  const byName = new Map<string, Object3D>();
  scene.traverse((object) => {
    if (object.name !== "" && !byName.has(object.name)) {
      byName.set(object.name, object);
    }
  });
  return byName;
}
