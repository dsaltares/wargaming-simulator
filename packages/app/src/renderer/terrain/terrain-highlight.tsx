import type { GameStore } from "@wargaming/core/game-store.ts";
import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { terrainFootprint } from "@wargaming/core/model/terrain-footprint.ts";
import { useEffect, useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, type Plane } from "three";
import { footprintOutline } from "#/logic/terrain-highlight.ts";
import { SELECTION_COLOUR } from "#/renderer/colours.ts";
import { useHills } from "#/renderer/game-store-hooks.ts";
import { OVERLAY_RENDER_ORDER } from "#/renderer/overlay.ts";
import { toThree } from "#/renderer/three-mapping.ts";

// req: terrain-select.highlight
export const TERRAIN_HIGHLIGHT_PREFIX = "terrain-selected:";
/** How far above the ground the outline lies. */
const HIGHLIGHT_LIFT = 0.5;
/** The outline never takes pointer hits. */
const NO_RAYCAST = () => undefined;

function outlineGeometry(piece: TerrainPiece, hills: readonly TerrainPiece[]): BufferGeometry {
  const positions = footprintOutline(terrainFootprint(piece)).flatMap((point) =>
    toThree(point, groundHeight(hills, point) + HIGHLIGHT_LIFT),
  );
  return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(positions, 3));
}

type TerrainHighlightProps = {
  store: GameStore;
  piece: TerrainPiece;
  planes: readonly Plane[];
};

// req: terrain-select.highlight, terrain.clip
/**
 * A selected piece's `terrain-selected:<id>` outline on the ground in the selection colour, cut
 * at the table's edges. It skips the depth test and is drawn last, so terrain never hides it.
 */
export function TerrainHighlight({ store, piece, planes }: TerrainHighlightProps) {
  const hills = useHills(store);
  const geometry = useMemo(() => outlineGeometry(piece, hills), [piece, hills]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useMemo(
    () =>
      new LineBasicMaterial({
        color: SELECTION_COLOUR,
        depthTest: false,
        depthWrite: false,
        clippingPlanes: [...planes],
      }),
    [planes],
  );
  useEffect(() => () => material.dispose(), [material]);
  return (
    <lineLoop
      name={`${TERRAIN_HIGHLIGHT_PREFIX}${piece.id}`}
      geometry={geometry}
      material={material}
      renderOrder={OVERLAY_RENDER_ORDER}
      raycast={NO_RAYCAST}
    />
  );
}
