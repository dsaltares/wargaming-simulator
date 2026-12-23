import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { withPlayer } from "@wargaming/core/model/players.ts";
import type { Troop } from "@wargaming/core/triumph/troop.ts";
import { DEFAULT_SKIRMISH_MM } from "#/logic/unit-form.ts";
import type { TroopSpec } from "./troop-form.ts";
import { TROOPS, troopBase } from "./troops.ts";

export function placeholderId(kind: "unit" | "stand", index: number): EntityId {
  return `row-${kind}-${index}`.padEnd(21, "X");
}

// req: troop.add, troop.add-place, player.add-field
/**
 * The `table.paste` args of the troops before `pastePlan`: one-stand skirmish units of the player
 * named after the type, side by side facing 0 and centred on (0, 0), the first the general if asked.
 */
export function troopRow({ type, count, general, player }: TroopSpec): TablePasteArgs {
  const base = troopBase(type);
  const units = Array.from({ length: count }, (_, index) => {
    const standId = placeholderId("stand", index);
    const troop: Troop = general && index === 0 ? { type, general } : { type };
    return {
      unit: withPlayer(
        {
          id: placeholderId("unit", index),
          name: TROOPS[type].name,
          formation: { type: "skirmish", ...DEFAULT_SKIRMISH_MM } as const,
          standIds: [standId],
        },
        player,
      ),
      stands: [
        {
          id: standId,
          base,
          position: { x: (index - (count - 1) / 2) * base.width, y: 0 },
          facing: 0,
          troop,
        },
      ],
    };
  });
  return { units, terrain: [], looseTokens: [] };
}
