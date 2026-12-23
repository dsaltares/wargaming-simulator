import { unitCentre } from "@wargaming/core/model/formation.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { coveringTokens } from "@wargaming/core/model/loose-tokens.ts";
import { playerOfUnit } from "@wargaming/core/model/players.ts";
import type { UnitToken } from "@wargaming/core/model/tokens.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { looseTokenName } from "./loose-catalog.ts";
import { unitHolding } from "./selection.ts";
import { TOKEN_CATALOG } from "./token-catalog.ts";
import { isOutOfCoherency } from "./unit-coherency.ts";

export type UnitLabel = { text: string; at: PlanePoint };

// req: unit.label, token.label
/** The label for the hovered stand's unit, over the unit's centre; null with nothing hovered. */
export function hoverLabel(state: GameState, standId: EntityId | null): UnitLabel | null {
  const unit = standId === null ? undefined : unitHolding(state, standId);
  if (unit === undefined) {
    return null;
  }
  const stand = state.stands.find(({ id }) => id === standId);
  const wounds = stand?.wounds;
  const parts = [
    nameText(unit, state),
    ...(unit.tokens ?? []).map(tokenText),
    ...(wounds === undefined ? [] : [`Wounds ${wounds}`]),
    ...(stand === undefined ? [] : coveringTokens(state, stand)).map(
      (token) => `Under ${looseTokenName(token)}`,
    ),
  ];
  return { text: parts.join(" · "), at: unitCentre(unit, state.stands) };
}

// req: unit.label
function nameText(unit: Unit, state: GameState): string {
  const player = playerOfUnit(state, unit);
  const owned = player === undefined ? unit.name : `${unit.name} — ${player.name}`;
  return isOutOfCoherency(unit, state.stands) ? `${owned} — out of coherency` : owned;
}

// req: token.label
function tokenText({ kind, count }: UnitToken): string {
  const { name } = TOKEN_CATALOG[kind];
  return count > 1 ? `${name} ${count}` : name;
}
