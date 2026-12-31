import { DirectionalLight, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { fromSun, SUN_DISTANCE, shadowArea, shadowCasterCorners } from "#/logic/shadow-area.ts";
import { sunDirection } from "#/logic/sun.ts";

const LARGEST = { width: 3600, depth: 3600 };

/** Three's own shadow camera for a sun placed as the view places it, given the area. */
function threeShadowCamera(table: { width: number; depth: number }) {
  const { x, y, z } = sunDirection();
  const sun = new DirectionalLight();
  sun.position.set(x * SUN_DISTANCE, y * SUN_DISTANCE, z * SUN_DISTANCE);
  Object.assign(sun.shadow.camera, shadowArea(table));
  sun.shadow.camera.updateProjectionMatrix();
  sun.updateMatrixWorld();
  sun.shadow.updateMatrices(sun);
  return sun.shadow.camera;
}

describe("the shadow area", () => {
  it("[light.shadow-area#largest] holds the corners of a 3600 × 3600 mm table and its tray, and 300 mm above them", () => {
    const area = shadowArea(LARGEST);
    const corners = shadowCasterCorners(LARGEST);
    expect(corners).toHaveLength(16);
    expect(corners).toContainEqual({ x: 1800, y: 300, z: -1800 });
    expect(corners).toContainEqual({ x: -1830 - 200, y: 0, z: 150 });

    for (const corner of corners) {
      const seen = fromSun(corner);
      expect(seen.x).toBeGreaterThan(area.left);
      expect(seen.x).toBeLessThan(area.right);
      expect(seen.y).toBeGreaterThan(area.bottom);
      expect(seen.y).toBeLessThan(area.top);
      expect(seen.depth).toBeGreaterThan(area.near);
      expect(seen.depth).toBeLessThan(area.far);
    }
  });

  it("[light.shadow-area#largest] Three's shadow camera sees every corner inside its box", () => {
    const camera = threeShadowCamera(LARGEST);

    for (const { x, y, z } of shadowCasterCorners(LARGEST)) {
      const ndc = new Vector3(x, y, z).project(camera);
      for (const value of [ndc.x, ndc.y, ndc.z]) {
        expect(Math.abs(value)).toBeLessThan(1);
      }
    }
  });

  it("[light.shadow-area#largest] its far side reaches the shadows the corners cast on the ground", () => {
    const camera = threeShadowCamera(LARGEST);
    const towardsGround = new Vector3(...Object.values(sunDirection())).negate();

    for (const { x, y, z } of shadowCasterCorners(LARGEST)) {
      const reach = (y + 70) / -towardsGround.y;
      const onGround = new Vector3(x, y, z).addScaledVector(towardsGround, reach);
      expect(onGround.y).toBeCloseTo(-70, 6);
      expect(Math.abs(onGround.project(camera).z)).toBeLessThan(1);
    }
  });
});
