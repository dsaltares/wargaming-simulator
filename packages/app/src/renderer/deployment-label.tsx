import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { useEffect, useMemo } from "react";
import { CanvasTexture, MeshBasicMaterial, type Plane, SRGBColorSpace } from "three";
import { toThree } from "./three-mapping.ts";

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
// Opaque with its clear pixels cut, so it is drawn after the ground and terrain but under stands.
const LABEL_RENDER_ORDER = 1;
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

type DeploymentLabelProps = {
  id: string;
  text: string;
  colour: string;
  centre: PlanePoint;
  height: number;
  planes: Plane[];
};

// req: deploy.render
/** A zone's name lying flat at `centre`, read from the south, drawn over hills. */
export function DeploymentLabel({
  id,
  text,
  colour,
  centre,
  height,
  planes,
}: DeploymentLabelProps) {
  const art = useMemo(() => labelArt(text, colour), [text, colour]);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        map: art.texture,
        alphaTest: ALPHA_TEST,
        depthTest: false,
        depthWrite: false,
        clippingPlanes: planes,
      }),
    [art, planes],
  );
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
      position={toThree(centre, height)}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={LABEL_RENDER_ORDER}
      material={material}
      userData={{ shown: text }}
    >
      <planeGeometry args={[art.width, art.depth]} />
    </mesh>
  );
}
