import { useFrame } from "@react-three/fiber";

/**
 * An input edge driven by the render loop (design §2c). The canvas draws on demand, so an edge
 * with work left calls R3F's `invalidate()` to get the next frame.
 */
export type FrameEdge = { update(dt: number): void };

/** The render loop passes the real delta, capped so a stalled tab doesn't jump (design §3). */
const MAX_FRAME_SECONDS = 0.1;

type FrameLoopProps = { edges: readonly FrameEdge[] };

/** The one `useFrame` in the app: per-frame work mutates Three objects, never React state. */
export function FrameLoop({ edges }: FrameLoopProps) {
  useFrame((_, delta) => {
    const dt = Math.min(delta, MAX_FRAME_SECONDS);
    for (const edge of edges) {
      edge.update(dt);
    }
  });
  return null;
}

export const NO_EDGES: readonly FrameEdge[] = [];
