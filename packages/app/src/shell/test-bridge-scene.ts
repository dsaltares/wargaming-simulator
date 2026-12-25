import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { type LooseKind, LooseKindSchema } from "@wargaming/core/model/loose-tokens.ts";
import { type TokenKind, TokenKindSchema } from "@wargaming/core/model/tokens.ts";
import {
  Box3,
  LineLoop,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";
import type { Vec3 } from "#/logic/camera.ts";
import type { DiePose } from "#/logic/dice-tray.ts";
import { dieIndex } from "#/renderer/dice-poses.ts";
import { DICE_GROUP_NAME } from "#/renderer/die-mesh.tsx";
import { LOOSE_PREFIX } from "#/renderer/loose-layer.tsx";
import { MEASURE_RING_NAME } from "#/renderer/measure-mesh.tsx";
import { getScene } from "#/renderer/scene-access.ts";
import { TOP_FACE } from "#/renderer/table-mesh.tsx";
import { quaternionFromThree, vec3FromThree } from "#/renderer/three-mapping.ts";
import { TOKEN_PREFIX } from "#/renderer/token-layer.tsx";

export type BridgeLooseDisc = {
  id: EntityId;
  kind: LooseKind;
  x: number;
  y: number;
  diameter: number;
  shown: string;
  bottom: number;
  up: Vec3;
};

export type BridgeTokenDisc = {
  unitId: EntityId;
  kind: TokenKind;
  x: number;
  y: number;
  shown: string;
};

export type BridgeTableTop = { map: string; repeat: { x: number; y: number } };

export type BridgeDiePose = DiePose & { opacity: number };

// req: measure.range
/** The drawn ring's vertices back on the table plane, or null with no ring drawn. */
export function drawnRing(): PlanePoint[] | null {
  const ring = getScene()?.getObjectByName(MEASURE_RING_NAME);
  if (!(ring instanceof LineLoop)) {
    return null;
  }
  ring.updateMatrixWorld();
  const position = ring.geometry.getAttribute("position");
  return Array.from({ length: position.count }, (_, i) => {
    const world = ring.localToWorld(new Vector3().fromBufferAttribute(position, i));
    return { x: world.x, y: -world.z };
  });
}

// req: dice.tray, dice.tray-failed
/** The drawn dice's poses, read back from the scene, and their materials' opacity. */
export function drawnDicePoses(): BridgeDiePose[] {
  const dice = getScene()?.getObjectByName(DICE_GROUP_NAME)?.children ?? [];
  return [...dice]
    .sort((a, b) => dieIndex(a) - dieIndex(b))
    .map((die) => ({
      position: vec3FromThree(die.position),
      rotation: quaternionFromThree(die.quaternion),
      opacity: die instanceof Mesh ? opacityOf(die.material) : 1,
    }));
}

function opacityOf(material: Material | Material[]): number {
  return (Array.isArray(material) ? material[0] : material)?.opacity ?? 1;
}

// req: mat.render
export function drawnTableTop(): BridgeTableTop | null {
  const table = getScene()?.getObjectByName("table");
  const top = table instanceof Mesh && Array.isArray(table.material) && table.material[TOP_FACE];
  if (!(top instanceof MeshStandardMaterial) || top.map === null) {
    return null;
  }
  return { map: top.map.name, repeat: { x: top.map.repeat.x, y: top.map.repeat.y } };
}

// req: token.discs
/** The drawn `token:<unit ID>:<kind>` discs, read back from the scene. */
export function drawnTokenDiscs(): BridgeTokenDisc[] {
  const discs: Object3D[] = [];
  getScene()?.traverse((object) => {
    if (object.name.startsWith(TOKEN_PREFIX)) {
      discs.push(object);
    }
  });
  return discs.map((disc) => {
    const [unitId = "", kind] = disc.name.slice(TOKEN_PREFIX.length).split(":");
    const at = disc.getWorldPosition(new Vector3());
    return {
      unitId,
      kind: TokenKindSchema.parse(kind),
      x: at.x,
      y: -at.z,
      shown: String(disc.userData.shown),
    };
  });
}

// req: loose.render
/** The drawn `loose:<id>` discs, read back from the scene, in the game's list order. */
export function drawnLooseDiscs(game: GameState): BridgeLooseDisc[] {
  const scene = getScene();
  return (game.looseTokens ?? []).flatMap(({ id }) => {
    const disc = scene?.getObjectByName(`${LOOSE_PREFIX}${id}`);
    return disc instanceof Mesh ? [looseDisc(id, disc)] : [];
  });
}

function looseDisc(id: EntityId, disc: Mesh): BridgeLooseDisc {
  disc.updateWorldMatrix(true, false);
  const at = disc.getWorldPosition(new Vector3());
  const turn = disc.getWorldQuaternion(new Quaternion());
  disc.geometry.computeBoundingBox();
  const size = (disc.geometry.boundingBox ?? new Box3()).getSize(new Vector3());
  const up = vec3FromThree(new Vector3(0, 1, 0).applyQuaternion(turn));
  return {
    id,
    kind: LooseKindSchema.parse(disc.userData.kind),
    x: at.x,
    y: -at.z,
    diameter: size.x,
    shown: String(disc.userData.shown),
    bottom: at.y,
    up,
  };
}
