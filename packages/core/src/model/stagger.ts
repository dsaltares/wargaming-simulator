import type { Base } from "./base.ts";
import { roundPosition } from "./clamp.ts";
import { footprintOf } from "./formation.ts";
import type { PlanePoint, Point } from "./geometry.ts";
import { cosF, sinF } from "./trig.ts";
import { add, scale, sub } from "./vector.ts";

export type Staggering = { files: number; chain: number; facing: number; centre: PlanePoint };

// req: state.stagger
// req: state.stagger-place
/**
 * The members' centres, in order, staggered in rows of `files` and `files + 1` in turn, front to
 * back, centred on `centre` and turned to `facing`; rounded to 0.1 mm.
 */
export function staggeredLayout(
  members: readonly { base: Base }[],
  { files, chain, facing, centre }: Staggering,
): Point[] {
  if (members.length === 0) {
    return [];
  }
  const footprints = members.map(({ base }) => footprintOf(base));
  const width = Math.max(...footprints.map(({ w }) => w));
  const depth = Math.max(...footprints.map(({ d }) => d));
  const gap = Math.floor(chain / 2);
  const pitch = width + gap;
  const rowPitch = Math.max(depth, Math.round(((depth + gap) * Math.sqrt(3)) / 2));
  const centres = members.map((_, i) => staggeredSlot(i, files, pitch, rowPitch));
  const mean = scale(
    centres.reduce((sum, point) => add(sum, point), { x: 0, y: 0 }),
    1 / centres.length,
  );
  const sin = sinF(facing);
  const cos = cosF(facing);
  return centres.map((point) => {
    const { x, y } = sub(point, mean);
    return {
      x: roundPosition(centre.x + x * cos + y * sin),
      y: roundPosition(centre.y - x * sin + y * cos),
    };
  });
}

// req: state.stagger
/** The i-th centre relative to the front row's first: rows of `files` and `files + 1` in turn. */
function staggeredSlot(i: number, files: number, pitch: number, rowPitch: number): PlanePoint {
  const perPair = 2 * files + 1;
  const inPair = i % perPair;
  const back = inPair >= files;
  const row = 2 * Math.floor(i / perPair) + (back ? 1 : 0);
  const file = back ? inPair - files : inPair;
  const shift = back ? -pitch / 2 : 0;
  return { x: shift + file * pitch, y: -row * rowPitch };
}
