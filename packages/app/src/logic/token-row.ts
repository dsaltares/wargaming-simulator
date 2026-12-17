import { footprint } from "@wargaming/core/model/footprint.ts";
import { axesAt, unitCentre, unitFacing, unitStands } from "@wargaming/core/model/formation.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import { support } from "@wargaming/core/model/support.ts";
import type { TokenKind } from "@wargaming/core/model/tokens.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { add, dot, neg, scale, sub } from "@wargaming/core/model/vector.ts";

export type TokenDisc = { kind: TokenKind; count: number; x: number; y: number; facing: number };

// req: token.discs
export const TOKEN_DISC_DIAMETER = 25;
const ROW_GAP = 17.5;
const DISC_SPACING = 30;

// req: token.discs
/**
 * Where the unit's token discs go, in catalogue order: on the line C − (b + 17.5)·F, b the
 * farthest its stands' footprints reach behind C, 30 mm apart along R and centred. Not rounded.
 */
export function tokenRow(unit: Unit, stands: readonly Stand[]): TokenDisc[] {
  const tokens = unit.tokens ?? [];
  if (tokens.length === 0) {
    return [];
  }
  const centre = unitCentre(unit, stands);
  const facing = unitFacing(unit, stands);
  const { forward, right } = axesAt(facing);
  const behind = neg(forward);
  const reach = Math.max(
    ...unitStands(unit, stands).map((stand) =>
      dot(sub(support(footprint(stand), 0)(behind), centre), behind),
    ),
  );
  const middle = add(centre, scale(behind, reach + ROW_GAP));
  return tokens.map(({ kind, count }, i) => {
    const at = add(middle, scale(right, (i - (tokens.length - 1) / 2) * DISC_SPACING));
    return { kind, count, x: at.x, y: at.y, facing };
  });
}
