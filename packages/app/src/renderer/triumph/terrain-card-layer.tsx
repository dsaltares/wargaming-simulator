import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { memo, useEffect, useMemo } from "react";
import {
  type BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  MeshBasicMaterial,
  type Plane,
  SRGBColorSpace,
} from "three";
import { type CurrentCard, cardOf } from "#/logic/triumph/terrain-cards.ts";
import type { AppliedStore } from "#/renderer/applied-store.ts";
import { useEdgePlanes, useLocalClipping } from "#/renderer/edge-planes.ts";
import { useTable } from "#/renderer/game-store-hooks.ts";
import { drapedGeometry, type PlanMesh } from "#/renderer/terrain/drape-geometry.ts";
import {
  boxBorders,
  coastMeshes,
  type MarkerMeshes,
  markerMeshes,
  rectOutline,
  streamArrow,
} from "./terrain-card-meshes.ts";
import { type TerrainCardStore, useTerrainCard } from "./terrain-card-store.ts";

// req: card.overlay
export const TERRAIN_CARD_NAME = "terrain-card";
export const CARD_MARKER_PREFIX = "terrain-card-marker:";
export const CARD_NUMBER_PREFIX = "terrain-card-number:";
/** Over the deployment zones (0.2 to 0.3 mm), under flat terrain (`SURFACE_LIFT`). */
const CARD_LIFT = 0.4;
const COLOURS = {
  border: "#f4f1e8",
  coast: "#5b9bbf",
  wave: "#0369a1",
  stream: "#0284c7",
  marker: "#059669",
  bar: "#065f46",
  number: "#ffffff",
} as const;
/**
 * Drawn in this order, each over the last, in the opaque pass after the table (0) and before the
 * stand outlines (from 0.5), which test no depth; none writes depth.
 */
export const CARD_LAYERS = {
  coast: 0.1,
  border: 0.15,
  stream: 0.2,
  bar: 0.25,
  marker: 0.3,
  number: 0.35,
} as const;
const NUMBER_MM = { full: 60, half: 46 } as const;
const FONT_PX = 96;
const ALPHA_TEST = 0.5;

const flat = () => CARD_LIFT;

type MeshProps = {
  name?: string;
  mesh: PlanMesh;
  colour: string;
  layer: number;
  planes: Plane[];
};

// req: card.overlay
/** A plan mesh flat just above the table, in one unlit colour, cut at the table's edges. */
function CardMesh({ name, mesh, colour, layer, planes }: MeshProps) {
  const geometry: BufferGeometry = useMemo(() => drapedGeometry(mesh, flat), [mesh]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: colour,
        depthWrite: false,
        clippingPlanes: planes,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    [colour, planes],
  );
  useEffect(() => () => material.dispose(), [material]);
  return <mesh name={name} geometry={geometry} material={material} renderOrder={layer} />;
}

/** The number in white on a clear canvas, centred; its size in mm. */
function numberArt(text: string, heightMm: number) {
  const canvas = document.createElement("canvas");
  canvas.width = FONT_PX;
  canvas.height = FONT_PX;
  const context = canvas.getContext("2d");
  if (context !== null) {
    context.font = `bold ${FONT_PX * 0.75}px sans-serif`;
    context.fillStyle = COLOURS.number;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, FONT_PX / 2, FONT_PX / 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, size: heightMm / 0.75 };
}

/** A square at `centre`, each vertex's UV its place in the square, far edge up. */
function squareGeometry(centre: PlanePoint, size: number): BufferGeometry {
  const half = size / 2;
  const corners = rectOutline({
    minX: centre.x - half,
    minY: centre.y - half,
    maxX: centre.x + half,
    maxY: centre.y + half,
  });
  const geometry = drapedGeometry({ points: corners, triangles: [0, 1, 2, 0, 2, 3] }, flat);
  geometry.setAttribute("uv", new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  return geometry;
}

// req: card.overlay
/** A marker's number, upright as read from the near edge. */
function MarkerNumber({ marker, planes }: { marker: MarkerMeshes; planes: Plane[] }) {
  const art = useMemo(
    () => numberArt(String(marker.number), marker.half ? NUMBER_MM.half : NUMBER_MM.full),
    [marker],
  );
  const geometry = useMemo(() => squareGeometry(marker.centre, art.size), [marker.centre, art]);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        map: art.texture,
        alphaTest: ALPHA_TEST,
        depthWrite: false,
        clippingPlanes: planes,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    [art, planes],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(
    () => () => {
      material.dispose();
      art.texture.dispose();
    },
    [material, art],
  );
  return (
    <mesh
      name={`${CARD_NUMBER_PREFIX}${marker.number}`}
      geometry={geometry}
      material={material}
      renderOrder={CARD_LAYERS.number}
      userData={{ shown: String(marker.number) }}
    />
  );
}

// req: card.overlay
const CardDrawing = memo(function CardDrawingView({
  current,
  planes,
}: {
  current: CurrentCard;
  planes: Plane[];
}) {
  const card = useMemo(() => cardOf(current), [current]);
  const borders = useMemo(boxBorders, []);
  const coast = useMemo(() => coastMeshes(card), [card]);
  const arrows = useMemo(() => card.stream.map(streamArrow), [card]);
  const markers = useMemo(
    () => card.locations.map((_, index) => markerMeshes(card, index + 1)),
    [card],
  );
  return (
    <group name={TERRAIN_CARD_NAME} userData={{ card: current }}>
      <CardMesh
        mesh={coast.band}
        colour={COLOURS.coast}
        layer={CARD_LAYERS.coast}
        planes={planes}
      />
      <CardMesh mesh={coast.wave} colour={COLOURS.wave} layer={CARD_LAYERS.coast} planes={planes} />
      <CardMesh mesh={borders} colour={COLOURS.border} layer={CARD_LAYERS.border} planes={planes} />
      {arrows.map((arrow, i) => (
        <CardMesh
          key={String(i)}
          mesh={arrow}
          colour={COLOURS.stream}
          layer={CARD_LAYERS.stream}
          planes={planes}
        />
      ))}
      {markers.map((marker) => (
        <group key={marker.number}>
          <CardMesh
            mesh={marker.bars}
            colour={COLOURS.bar}
            layer={CARD_LAYERS.bar}
            planes={planes}
          />
          <CardMesh
            name={`${CARD_MARKER_PREFIX}${marker.number}`}
            mesh={marker.disc}
            colour={COLOURS.marker}
            layer={CARD_LAYERS.marker}
            planes={planes}
          />
          <MarkerNumber marker={marker} planes={planes} />
        </group>
      ))}
    </group>
  );
});

type TerrainCardLayerProps = { store: AppliedStore; cards: TerrainCardStore };

// req: card.overlay
/** The current terrain card flat on the table while "Show on the table" is on; never picked. */
export function TerrainCardLayer({ store, cards }: TerrainCardLayerProps) {
  const { card, shown } = useTerrainCard(cards);
  const planes = useEdgePlanes(useTable(store));
  useLocalClipping();
  if (card === null || !shown) {
    return null;
  }
  return <CardDrawing current={card} planes={planes} />;
}
