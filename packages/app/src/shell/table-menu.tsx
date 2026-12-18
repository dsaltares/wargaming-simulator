import type { GameStore } from "@wargaming/core/game-store.ts";
import { MatSchema } from "@wargaming/core/model/mat.ts";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "#/components/ui/dropdown-menu.tsx";
import { MAT_ORDER, MATS } from "#/logic/mats.ts";
import { useTable } from "#/renderer/game-store-hooks.ts";

export type MatRadioGroupProps = {
  /** The game whose table mat the group shows and sets. */
  store: GameStore;
};

// req: mat.menu, mat.choose
/** The "Table" submenu's contents: the mats under "Mat", with the game's current mat marked. */
export function MatRadioGroup({ store }: MatRadioGroupProps) {
  const { mat } = useTable(store);
  const onValueChange = (value: string) => {
    const parsed = MatSchema.safeParse(value);
    if (parsed.success && parsed.data !== mat) {
      store.dispatch({ type: "table.set-mat", args: { mat: parsed.data } });
    }
  };
  return (
    <>
      <DropdownMenuLabel>Mat</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={mat} onValueChange={onValueChange}>
        {MAT_ORDER.map((option) => (
          <DropdownMenuRadioItem key={option} value={option}>
            {MATS[option].name}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}
