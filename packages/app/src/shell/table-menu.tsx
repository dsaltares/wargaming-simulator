import type { GameStore } from "@wargaming/core/game-store.ts";
import { MatSchema } from "@wargaming/core/model/mat.ts";
import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { MAT_ORDER, MATS } from "#/logic/mats.ts";
import { useTable } from "#/renderer/game-store-hooks.ts";

export type TableMenuProps = {
  /** The game whose table mat the menu shows and sets. */
  store: GameStore;
};

// req: mat.menu, mat.choose
/** The "Table" menu: the mats, with the game's current mat marked. */
export function TableMenu({ store }: TableMenuProps) {
  const { mat } = useTable(store);
  const onValueChange = (value: string) => {
    const parsed = MatSchema.safeParse(value);
    if (parsed.success && parsed.data !== mat) {
      store.dispatch({ type: "table.set-mat", args: { mat: parsed.data } });
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm">
          Table
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>Mat</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={mat} onValueChange={onValueChange}>
          {MAT_ORDER.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {MATS[option].name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
