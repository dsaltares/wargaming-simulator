import { Canvas, useFrame } from "@react-three/fiber";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { useState } from "react";
import { Box3, type Camera, Sphere, Vector3 } from "three";
import "#/index.css";
import { createGameStore } from "@wargaming/core/game-store.ts";
import { FIELD_OF_VIEW } from "#/logic/camera.ts";
import { thumbnailEye, thumbnailGame, thumbnailPiece } from "#/logic/terrain-thumbnail.ts";
import { THUMBNAIL_BACKGROUND } from "./colours.ts";
import { SceneAccess } from "./game-scene.tsx";
import {
  SceneLighting,
  SHADOW_MAP_SIZE,
  VIEW_SHADOWS,
  VIEW_TONE_MAPPING,
} from "./lighting/scene-lighting.tsx";
import { MatTexturesProvider } from "./mat-texture-context.tsx";
import { createMatTextures } from "./mat-textures.ts";
import { createModelCache } from "./terrain/model-cache.ts";
import { TerrainModelsProvider } from "./terrain/model-cache-context.tsx";
import { createTerrainModelLoader } from "./terrain/model-loader.ts";
import { TERRAIN_PREFIX, TerrainLayer } from "./terrain/terrain-layer.tsx";
import { createTerrainStore } from "./terrain-store.ts";

const THUMBNAIL_SHADOWS = { ...VIEW_SHADOWS, autoUpdate: true };

/** How much of the view's half-width or half-height the piece's farthest corner reaches. */
const FILL = 0.9;

function cornersOf(box: Box3): Vector3[] {
  const { min, max } = box;
  return [0, 1, 2, 3, 4, 5, 6, 7].map(
    (i) => new Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z),
  );
}

/** How far the box's corners reach from the view's centre, as a share of its half-size. */
function extentOf(corners: readonly Vector3[], camera: Camera): number {
  camera.updateMatrixWorld();
  return Math.max(
    ...corners.map((corner) => {
      const { x, y } = corner.clone().project(camera);
      return Math.max(Math.abs(x), Math.abs(y));
    }),
  );
}

// req: gallery.open
/**
 * Keeps the camera on the piece from the three-quarter view as its look loads: from the bounding
 * sphere's distance, moved in or out until the box's corners fill the view.
 */
function FramePiece({ name }: { name: string }) {
  useFrame(({ scene, camera }) => {
    const piece = scene.getObjectByName(name);
    if (piece === undefined) {
      return;
    }
    const box = new Box3().setFromObject(piece);
    const { center, radius } = box.getBoundingSphere(new Sphere());
    const eye = thumbnailEye(center, radius);
    camera.position.set(eye.x, eye.y, eye.z);
    camera.lookAt(center);
    const corners = cornersOf(box);
    for (let pass = 0; pass < 3; pass++) {
      const scale = extentOf(corners, camera) / FILL;
      camera.position.sub(center).multiplyScalar(scale).add(center);
    }
  });
  return null;
}

// req: gallery.open
// req: light.natural-models
/**
 * The `?thumbnail=<kind>` page: one piece at its default size on a neutral background, in the
 * game's light on the Grass mat. Frames are drawn continuously, so the shadow map follows the model
 * as it loads without the game's `ShadowUpdate`.
 */
export function ThumbnailView({ kind }: { kind: TerrainKind }) {
  const [store] = useState(() => createGameStore(thumbnailGame(kind)));
  const [terrain] = useState(() => createTerrainStore());
  const [matTextures] = useState(() => createMatTextures());
  const [terrainModels] = useState(() => createModelCache(createTerrainModelLoader()));
  return (
    <MatTexturesProvider matTextures={matTextures}>
      <TerrainModelsProvider terrainModels={terrainModels}>
        <main aria-label="Thumbnail" className="h-dvh w-full">
          <Canvas
            camera={{ fov: FIELD_OF_VIEW, near: 1, far: 20000 }}
            gl={VIEW_TONE_MAPPING}
            shadows={THUMBNAIL_SHADOWS}
          >
            <color attach="background" args={[THUMBNAIL_BACKGROUND]} />
            <SceneLighting
              store={store}
              enableAdvancedLighting
              shadowMapSize={SHADOW_MAP_SIZE}
              lonePiece
            />
            <SceneAccess />
            <TerrainLayer store={store} terrain={terrain} />
            <FramePiece name={`${TERRAIN_PREFIX}${thumbnailPiece(kind).id}`} />
          </Canvas>
        </main>
      </TerrainModelsProvider>
    </MatTexturesProvider>
  );
}
