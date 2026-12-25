import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { withPlayer } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import type { Troop } from "@wargaming/core/triumph/troop.ts";
import { DEFAULT_SKIRMISH_MM } from "#/logic/formation-form.ts";
import type { TroopSpec } from "./troop-form.ts";
import { TROOPS, troopBase } from "./troops.ts";

export function placeholderId(kind: "unit" | "stand", index: number): EntityId {
  return `row-${kind}-${index}`.padEnd(21, "X");
}

// req: troop.add
/** The troops of the form: `count` stands of `type`, the first alone the general if asked. */
export function specTroops({ type, count, general }: TroopSpec): Troop[] {
  return Array.from({ length: count }, (_, index) =>
    general && index === 0 ? { type, general } : { type },
  );
}

// req: troop.add, troop.add-place, player.add-field, army.place-where
/**
 * The `table.paste` args of the troops before they are placed: one-stand skirmish units of the
 * player named after their types, side by side facing 0 with their fronts in line, centred on
 * (0, 0) across the row's width and the depth of its deepest stand.
 */
export function troopRow(troops: readonly Troop[], player: Seat): TablePasteArgs {
  const bases = troops.map(({ type }) => troopBase(type));
  const width = bases.reduce((sum, base) => sum + base.width, 0);
  const front = Math.max(...bases.map(({ depth }) => depth)) / 2;
  let left = -width / 2;
  const units = troops.map((troop, index) => {
    const standId = placeholderId("stand", index);
    const base = bases[index] ?? troopBase(troop.type);
    const x = left + base.width / 2;
    left += base.width;
    return {
      unit: withPlayer(
        {
          id: placeholderId("unit", index),
          name: TROOPS[troop.type].name,
          formation: { type: "skirmish", ...DEFAULT_SKIRMISH_MM } as const,
          standIds: [standId],
        },
        player,
      ),
      stands: [{ id: standId, base, position: { x, y: front - base.depth / 2 }, facing: 0, troop }],
    };
  });
  return { units, terrain: [], looseTokens: [] };
}
