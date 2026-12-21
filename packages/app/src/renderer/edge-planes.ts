import { useThree } from "@react-three/fiber";
import type { Table } from "@wargaming/core/model/game-state.ts";
import { useEffect, useMemo } from "react";
import { Plane, Vector3 } from "three";

// req: terrain.clip, deploy.render
/** One plane per table edge, each keeping the table's side; moved in place when the table changes. */
export function useEdgePlanes(table: Pick<Table, "width" | "depth">): Plane[] {
  const planes = useMemo(
    () => [
      new Plane(new Vector3(-1, 0, 0)),
      new Plane(new Vector3(1, 0, 0)),
      new Plane(new Vector3(0, 0, -1)),
      new Plane(new Vector3(0, 0, 1)),
    ],
    [],
  );
  useMemo(() => {
    const [east, west, south, north] = planes;
    east?.set(east.normal, table.width / 2);
    west?.set(west.normal, table.width / 2);
    south?.set(south.normal, table.depth / 2);
    north?.set(north.normal, table.depth / 2);
  }, [planes, table.width, table.depth]);
  return planes;
}

// req: terrain.clip, deploy.render
export function useLocalClipping(): void {
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    gl.localClippingEnabled = true;
  }, [gl]);
}
