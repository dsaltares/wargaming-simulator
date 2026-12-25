import { useThree } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { attachDiceAnimation } from "./dice-animation-edge.ts";
import { attachDicePoses } from "./dice-poses.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import { NO_EDGES } from "./frame-loop.tsx";
import type { SceneProps } from "./scene-props.ts";

// req: dice.tray, dice.tumble
/**
 * Poses the dice each frame, tumbling or at rest, and asks for a frame whenever the game
 * changes under them. The poses are drawn before the tumble's clocks advance.
 */
export function useDiceEdges({ store, prefersReducedMotion }: SceneProps): readonly FrameEdge[] {
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  const [edges, setEdges] = useState<readonly FrameEdge[]>(NO_EDGES);
  useEffect(() => store.subscribe(() => invalidate()), [store, invalidate]);
  useEffect(() => {
    const animation = attachDiceAnimation({ store, invalidate, prefersReducedMotion });
    setEdges([attachDicePoses(scene, animation.pose), animation]);
    return () => {
      animation.dispose();
      setEdges(NO_EDGES);
    };
  }, [scene, store, invalidate, prefersReducedMotion]);
  return edges;
}
