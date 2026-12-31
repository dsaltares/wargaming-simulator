import { type DirectionalLight, type Scene, type Texture, Vector3 } from "three";
import { getScene } from "#/renderer/scene-access.ts";

export function viewScene(): Scene {
  const scene = getScene();
  if (scene === null) {
    throw new Error("No scene mounted");
  }
  return scene;
}

export function sun(): DirectionalLight {
  return viewScene().getObjectByName("sun") as DirectionalLight;
}

/** The unit direction from the table towards the sun. */
export function sunDirection(): Vector3 {
  const light = sun();
  light.updateMatrixWorld();
  light.target.updateMatrixWorld();
  const from = new Vector3().setFromMatrixPosition(light.target.matrixWorld);
  return new Vector3().setFromMatrixPosition(light.matrixWorld).sub(from).normalize();
}

/** The background, the sun's colour and strength, and the soft light the scene shows. */
export function look() {
  const scene = viewScene();
  return {
    background: (scene.background as Texture | null)?.name,
    sun: sun().color.getHexString(),
    strength: sun().intensity,
    softLight: scene.environment?.name,
  };
}
