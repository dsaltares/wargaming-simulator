import { useEffect, useMemo } from "react";
import { type BufferGeometry, type CanvasTexture, MeshBasicMaterial, type Plane } from "three";

const ALPHA_TEST = 0.5;

type LabelMeshProps = {
  name: string;
  geometry: BufferGeometry;
  /** The text's art; it, the geometry and the material are freed with the mesh. */
  texture: CanvasTexture;
  planes: Plane[];
  /** What the art says, for tests to read. */
  shown: string;
  /** Drawn over whatever lies on the ground, at this place in the order. */
  overlayOrder?: number;
};

// req: deploy.render, card.overlay
/** Text drawn flat on the ground, just above what it lies on. */
export function LabelMesh(props: LabelMeshProps) {
  const { name, geometry, texture, planes, shown, overlayOrder } = props;
  const depthWrite = overlayOrder === undefined;
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        map: texture,
        alphaTest: ALPHA_TEST,
        depthWrite,
        clippingPlanes: planes,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    [texture, depthWrite, planes],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh
      name={name}
      geometry={geometry}
      material={material}
      renderOrder={overlayOrder ?? 0}
      userData={{ shown }}
    />
  );
}
