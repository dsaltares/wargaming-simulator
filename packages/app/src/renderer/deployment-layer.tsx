import type { GameStore } from "@wargaming/core/game-store.ts";
import { closedRing } from "@wargaming/core/lists.ts";
import type { DeploymentLine, Zone } from "@wargaming/core/model/deployment.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { memo, useEffect, useMemo } from "react";
import { type BufferGeometry, MeshBasicMaterial, type Plane } from "three";
import { polygonCentroid } from "#/logic/polygon-centroid.ts";
import { SIDE_COLOURS } from "#/logic/side-colours.ts";
import { DEPLOYMENT_LINE_COLOUR } from "./colours.ts";
import { DeploymentLabel } from "./deployment-label.tsx";
import { useEdgePlanes, useLocalClipping } from "./edge-planes.ts";
import { useDeployment, useHills, useTable } from "./game-store-hooks.ts";
import type { ShowDeploymentStore } from "./show-deployment-store.ts";
import { useShowDeployment } from "./show-deployment-store-hooks.ts";
import {
  drapedGeometry,
  type PlanMesh,
  pathMesh,
  polygonMesh,
  refine,
} from "./terrain/drape-geometry.ts";

// req: deploy.render
export const DEPLOY_ZONE_PREFIX = "deploy-zone:";
export const DEPLOY_LINE_PREFIX = "deploy-line:";
export const DEPLOY_FILL_NAME = "deploy-fill";
export const DEPLOY_EDGE_NAME = "deploy-edge";
/** Under terrain areas (`SURFACE_LIFT`); edges and lines a little over the fills. */
const FILL_LIFT = 0.2;
const BAND_LIFT = 0.3;
const BAND_HALF_WIDTH = 1;
const FILL_OPACITY = 0.25;

type Look = { hills: readonly TerrainPiece[]; planes: Plane[] };

type DrapedProps = {
  name: string;
  mesh: PlanMesh;
  lift: number;
  colour: string;
  opacity: number;
  look: Look;
};

// req: deploy.render
/** A plan mesh on the ground, in one unlit colour, cut at the table's edges. */
function DrapedMesh({ name, mesh, lift, colour, opacity, look }: DrapedProps) {
  const geometry: BufferGeometry = useMemo(
    () => drapedGeometry(mesh, (point: PlanePoint) => groundHeight(look.hills, point) + lift),
    [mesh, look.hills, lift],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useMemo(() => {
    const translucent = opacity < 1;
    return new MeshBasicMaterial({
      color: colour,
      opacity,
      transparent: translucent,
      depthWrite: !translucent,
      clippingPlanes: look.planes,
      // A fraction of a mm is below the depth buffer's step from afar.
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
  }, [colour, opacity, look.planes]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh name={name} geometry={geometry} material={material} />;
}

// req: deploy.render
/** A zone: its translucent fill, its edge, and its name at its area centroid. */
const ZoneMesh = memo(function ZoneView({ zone, look }: { zone: Zone; look: Look }) {
  const fill = useMemo(() => refine(polygonMesh(zone.outline)), [zone.outline]);
  const edge = useMemo(() => pathMesh(closedRing(zone.outline), BAND_HALF_WIDTH), [zone.outline]);
  const centre = useMemo(() => polygonCentroid(zone.outline), [zone.outline]);
  const colour = SIDE_COLOURS[zone.side];
  return (
    <>
      <group name={`${DEPLOY_ZONE_PREFIX}${zone.id}`}>
        <DrapedMesh
          name={DEPLOY_FILL_NAME}
          mesh={fill}
          lift={FILL_LIFT}
          colour={colour}
          opacity={FILL_OPACITY}
          look={look}
        />
        <DrapedMesh
          name={DEPLOY_EDGE_NAME}
          mesh={edge}
          lift={BAND_LIFT}
          colour={colour}
          opacity={1}
          look={look}
        />
      </group>
      <DeploymentLabel
        id={zone.id}
        text={zone.name}
        colour={colour}
        centre={centre}
        lift={BAND_LIFT}
        hills={look.hills}
        planes={look.planes}
      />
    </>
  );
});

// req: deploy.render
/** A line: a white band on the ground. */
const LineMesh = memo(function LineView({ line, look }: { line: DeploymentLine; look: Look }) {
  const band = useMemo(() => pathMesh([line.from, line.to], BAND_HALF_WIDTH), [line]);
  return (
    <group name={`${DEPLOY_LINE_PREFIX}${line.id}`}>
      <DrapedMesh
        mesh={band}
        name={DEPLOY_EDGE_NAME}
        lift={BAND_LIFT}
        colour={DEPLOYMENT_LINE_COLOUR}
        opacity={1}
        look={look}
      />
    </group>
  );
});

type DeploymentLayerProps = {
  store: GameStore;
  /** Whether the zones, their labels and the lines are shown. */
  showDeployment: ShowDeploymentStore;
};

// req: deploy.render, deploy.show
/** The game's deployment zones and lines, draped on the table and cut at its edges; never picked. */
export function DeploymentLayer({ store, showDeployment }: DeploymentLayerProps) {
  const shown = useShowDeployment(showDeployment);
  const deployment = useDeployment(store);
  const table = useTable(store);
  const hills = useHills(store);
  const planes = useEdgePlanes(table);
  useLocalClipping();
  const look = useMemo(() => ({ hills, planes }), [hills, planes]);
  if (deployment === undefined) {
    return null;
  }
  return (
    <group visible={shown}>
      {deployment.zones.map((zone) => (
        <ZoneMesh key={zone.id} zone={zone} look={look} />
      ))}
      {deployment.lines.map((line) => (
        <LineMesh key={line.id} line={line} look={look} />
      ))}
    </group>
  );
}
