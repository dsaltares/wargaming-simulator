import type { GameStore } from "@wargaming/core/game-store.ts";
import { MatSchema } from "@wargaming/core/model/mat.ts";
import { type ReactNode, useState } from "react";
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "#/components/ui/dropdown-menu.tsx";
import { MAT_ORDER, MATS } from "#/logic/mats.ts";
import { useTable } from "#/renderer/game-store-hooks.ts";
import type { UnitsStore } from "#/renderer/units-store.ts";
import { useUnits } from "#/renderer/units-store-hooks.ts";
import { TableSetupDialog } from "./table-setup-dialog.tsx";

export type TableMenuProps = {
  /** The game whose table the submenu sets up. */
  store: GameStore;
  /** The units the "Table setup" dialog's sizes are typed in. */
  units: UnitsStore;
};

/** The "Table" submenu's items, and its "Table setup" dialog, which lives outside the menu. */
export type TableMenu = { items: ReactNode; dialog: ReactNode };

// req: setup.dialog, mat.menu
/** The "Table" submenu: "Setup…", which opens the "Table setup" dialog, then the mats. */
export function useTableMenu({ store, units }: TableMenuProps): TableMenu {
  const [setupOpen, setSetupOpen] = useState(false);
  const currentUnits = useUnits(units);
  return {
    items: (
      <>
        <DropdownMenuItem onSelect={() => setSetupOpen(true)}>Setup…</DropdownMenuItem>
        <DropdownMenuSeparator />
        <MatRadioGroup store={store} />
      </>
    ),
    dialog: (
      <TableSetupDialog
        open={setupOpen}
        onOpenChange={setSetupOpen}
        store={store}
        units={currentUnits}
      />
    ),
  };
}

export type MatRadioGroupProps = {
  /** The game whose table mat the group shows and sets. */
  store: GameStore;
};

// req: mat.menu, mat.choose
/** The mats under "Mat", with the game's current mat marked. */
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
