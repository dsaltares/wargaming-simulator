import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { TERRAIN_KINDS, type TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import {
  Box3,
  BoxGeometry,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { CONIFER_TREES, DECIDUOUS_TREES, scatter } from "#/logic/terrain-scatter.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { SCATTER_PREFIX, SURFACE_NAME, WATER_NAME } from "#/renderer/terrain/flat-piece.tsx";
import type { LoadModel } from "#/renderer/terrain/model-cache.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { frames } from "#test/browser/view-helpers.ts";

const HILL = {
  id: "HiLLXq8_Pw3rTz-k7Ld5A",
  kind: "hill",
  position: { x: 0, y: 0 },
  facing: 0,
  size: { type: "area", outline: "oval", width: 400, depth: 400, height: 40 },
} as const satisfies TerrainPiece;
const WOOD = {
  id: "W00dXq8_Pw3rTz-k7Ld5A",
  kind: "wood",
  position: { x: 0, y: 0 },
  facing: 300,
  size: { type: "area", outline: "oval", width: 200, depth: 200 },
} as const satisfies TerrainPiece;
const TREES: readonly string[] = [...DECIDUOUS_TREES, ...CONIFER_TREES];

/** A model whose parts sit off its origin and above 0, one of them without UVs. */
function offsetParts(): Group {
  const scene = new Group();
  const trunk = new Mesh(new BoxGeometry(2, 6, 2), new MeshBasicMaterial());
  trunk.position.set(3, 8, -1);
  const crown = new BoxGeometry(8, 10, 8);
  crown.deleteAttribute("uv");
  const top = new Mesh(crown, new MeshBasicMaterial());
  top.position.set(3, 16, -1);
  scene.add(trunk, top);
  return scene;
}

const fakeModels: LoadModel = () => Promise.resolve(offsetParts());

async function sceneObject(name: string): Promise<Object3D> {
  await expect.poll(() => getScene()?.getObjectByName(name), { timeout: 5000 }).toBeDefined();
  const object = getScene()?.getObjectByName(name);
  if (object === undefined) {
    throw new Error(`No object named ${name}`);
  }
  return object;
}

function instancedMeshes(group: Object3D, items: readonly string[]): InstancedMesh[] {
  const found: InstancedMesh[] = [];
  group.traverse((object) => {
    if (
      object instanceof InstancedMesh &&
      items.includes(object.name.slice(SCATTER_PREFIX.length))
    ) {
      found.push(object);
    }
  });
  return found;
}

/** Each instance's drawn bounds and up direction, in Three's axes. */
function instancePoses(mesh: InstancedMesh) {
  mesh.updateWorldMatrix(true, false);
  mesh.geometry.computeBoundingBox();
  const local = mesh.geometry.boundingBox ?? new Box3();
  return Array.from({ length: mesh.count }, (_, i) => {
    const matrix = new Matrix4();
    mesh.getMatrixAt(i, matrix);
    const world = mesh.matrixWorld.clone().multiply(matrix);
    const turn = new Quaternion();
    world.decompose(new Vector3(), turn, new Vector3());
    return {
      bounds: local.clone().applyMatrix4(world),
      up: new Vector3(0, 1, 0).applyQuaternion(turn),
    };
  });
}

function piece(id: string, kind: TerrainKind, x: number, y: number): TerrainPiece {
  const size = TERRAIN_KINDS[kind].size;
  const position = { x, y };
  if ("outline" in size) {
    return { id, kind, position, facing: 0, size: { type: "area", ...size } };
  }
  const points = [
    { x: -150, y: -40 },
    { x: 0, y: 30 },
    { x: 150, y: -20 },
  ];
  return { id, kind, position, facing: 0, size: { type: "path", width: size.width, points } };
}

/** The largest gap between each vertex's height and the ground under it plus `lift`. */
function liftError(mesh: Mesh, hills: readonly TerrainPiece[], lift: number): number {
  const positions = mesh.geometry.getAttribute("position");
  let worst = 0;
  for (let i = 0; i < positions.count; i++) {
    const point = { x: positions.getX(i), y: -positions.getZ(i) };
    worst = Math.max(worst, Math.abs(positions.getY(i) - groundHeight(hills, point) - lift));
  }
  return worst;
}

/** How many clipping planes each of the mesh's materials has. */
function clippingPlaneCounts(mesh: { material: Material | Material[] }): number[] {
  return [mesh.material].flat().map((material) => material.clippingPlanes?.length ?? 0);
}

describe("terrain draped over the ground", () => {
  beforeEach(async () => {
    await resetTheme();
    await render(<App store={createAppStore(createNewGame())} terrainModels={fakeModels} />);
    await sceneObject("table");
  });

  it("[terrain.drape#wood-on-hill] every tree of a wood on the hill's top stands upright with its base at 40", async () => {
    window.__wargaming?.setGame({ ...tableWith(), terrain: [HILL, WOOD] });
    const group = await sceneObject(`terrain:${WOOD.id}`);
    const trees = scatter(WOOD).filter(({ item }) => TREES.includes(item));
    await expect
      .poll(() => instancedMeshes(group, TREES).reduce((sum, mesh) => sum + mesh.count, 0))
      .toBe(trees.length);
    await frames(1);

    const poses = instancedMeshes(group, TREES).flatMap(instancePoses);
    expect(poses.length).toBeGreaterThan(1);
    for (const { bounds, up } of poses) {
      expect(Math.abs(bounds.min.y - 40)).toBeLessThanOrEqual(0.5);
      expect(up.distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-6);
    }
  });

  it("draws every flat area and path over the ground by drawing order, cut at the table's edges", async () => {
    const kinds = (Object.keys(TERRAIN_KINDS) as TerrainKind[]).filter(
      (kind) => TERRAIN_KINDS[kind].category !== "hill" && TERRAIN_KINDS[kind].type !== "model",
    );
    const pieces = kinds.map((kind, i) =>
      piece(
        `Flat${String(i).padStart(2, "0")}8_Pw3rTz-k7Ld5A`,
        kind,
        -600 + 120 * (i % 11),
        100 * (i % 3) - 100,
      ),
    );
    const terrain = [HILL, ...pieces];
    window.__wargaming?.setGame({ ...tableWith(), terrain });
    await frames(2);

    const drawn = await Promise.all(pieces.map(drawnFlat));
    for (const { kind, surface, structures } of drawn) {
      expect(surface !== undefined || structures.length > 0, kind).toBe(true);
      for (const structure of structures) {
        expect(clippingPlaneCounts(structure), kind).toEqual([4]);
      }
    }

    const surfaces = drawn.flatMap(({ surface, ...rest }) => (surface ? { surface, ...rest } : []));
    expect(surfaces.length).toBeGreaterThan(0);
    for (const { kind, surface, index } of surfaces) {
      expect(liftError(surface, [HILL], 0.5 + 0.05 * index), kind).toBeLessThan(0.01);
      expect((surface.material as MeshStandardMaterial).clippingPlanes, kind).toHaveLength(4);
    }

    const waters = drawn.flatMap(({ water, ...rest }) => (water ? { water, ...rest } : []));
    expect(waters.length).toBeGreaterThan(0);
    for (const { kind, water, index } of waters) {
      expect(liftError(water, [HILL], 0.525 + 0.05 * index), kind).toBeLessThan(0.01);
    }
  });
});

function meshNamed(group: Object3D, name: string): Mesh | undefined {
  const object = group.getObjectByName(name);
  return object instanceof Mesh ? object : undefined;
}

/** What is drawn of the i-th flat piece, whose drawing order counts from 1. */
async function drawnFlat({ id, kind }: TerrainPiece, i: number) {
  const group = await sceneObject(`terrain:${id}`);
  return {
    kind,
    index: i + 1,
    surface: meshNamed(group, SURFACE_NAME),
    water: meshNamed(group, WATER_NAME),
    structures: instancedMeshes(group, ["fence-post", "hedge", "stone-wall", "pipeline-pipes"]),
  };
}
