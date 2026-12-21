import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { useEffect, useMemo } from "react";
import {
  type BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  MeshBasicMaterial,
  type Plane,
  SRGBColorSpace,
} from "three";
import { drapedGeometry, type PlanMesh, refine } from "./terrain/drape-geometry.ts";

// req: deploy.render
export const DEPLOY_LABEL_PREFIX = "deploy-label:";
const CAP_HEIGHT_MM = 25;
const FONT_PX = 96;
/** A sans-serif capital's height over its font size. */
const CAP_RATIO = 0.72;
const CAP_PX = FONT_PX * CAP_RATIO;
const MM_PER_PX = CAP_HEIGHT_MM / CAP_PX;
const PADDING_PX = 8;
const FONT = `bold ${FONT_PX}px sans-serif`;
const ALPHA_TEST = 0.5;

type LabelArt = { texture: CanvasTexture; width: number; depth: number };

// req: deploy.render
/** The name in its colour on a clear canvas, its capitals centred; sizes in mm. */
function labelArt(text: string, colour: string): LabelArt {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (context !== null) {
    context.font = FONT;
  }
  const textWidth = context?.measureText(text).width ?? 0;
  // Resizing the canvas resets its context, so the font is set again below.
  canvas.width = Math.ceil(textWidth) + 2 * PADDING_PX;
  canvas.height = Math.ceil(FONT_PX * 1.4);
  if (context !== null) {
    context.font = FONT;
    context.fillStyle = colour;
    context.textAlign = "center";
    context.textBaseline = "alphabetic";
    context.fillText(text, canvas.width / 2, (canvas.height + CAP_PX) / 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, width: canvas.width * MM_PER_PX, depth: canvas.height * MM_PER_PX };
}

type Rect = { centre: PlanePoint; width: number; depth: number };

function rectMesh({ centre, width, depth }: Rect): PlanMesh {
  const [x0, x1] = [centre.x - width / 2, centre.x + width / 2];
  const [y0, y1] = [centre.y - depth / 2, centre.y + depth / 2];
  return {
    points: [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ],
    triangles: [0, 1, 2, 0, 2, 3],
  };
}

// req: deploy.render
/** The rectangle refined and draped, each vertex's UV its plan position in the rectangle. */
function drapedRect(rect: Rect, height: (point: PlanePoint) => number): BufferGeometry {
  const mesh = refine(rectMesh(rect));
  const geometry = drapedGeometry(mesh, height);
  const left = rect.centre.x - rect.width / 2;
  const bottom = rect.centre.y - rect.depth / 2;
  const uvs = mesh.points.flatMap(({ x, y }) => [
    (x - left) / rect.width,
    (y - bottom) / rect.depth,
  ]);
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  return geometry;
}

type DeploymentLabelProps = {
  id: string;
  text: string;
  colour: string;
  centre: PlanePoint;
  lift: number;
  hills: readonly TerrainPiece[];
  planes: Plane[];
};

// req: deploy.render
/**
 * A zone's name draped on the ground at `centre`, read from the south. Depth-tested, so pieces
 * standing on it hide it as they hide the zone.
 */
export function DeploymentLabel({
  id,
  text,
  colour,
  centre,
  lift,
  hills,
  planes,
}: DeploymentLabelProps) {
  const art = useMemo(() => labelArt(text, colour), [text, colour]);
  const geometry = useMemo(
    () =>
      drapedRect(
        { centre, width: art.width, depth: art.depth },
        (point) => groundHeight(hills, point) + lift,
      ),
    [centre, art, hills, lift],
  );
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        map: art.texture,
        alphaTest: ALPHA_TEST,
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
      name={`${DEPLOY_LABEL_PREFIX}${id}`}
      geometry={geometry}
      material={material}
      userData={{ shown: text }}
    />
  );
}
