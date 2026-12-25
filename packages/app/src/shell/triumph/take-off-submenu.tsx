import type { GameStore } from "@wargaming/core/game-store.ts";
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { type TakeOffPlace, takeOffCommand, takeOffEnabled } from "#/logic/triumph/take-off.ts";
import type { SelectionStore } from "#/renderer/selection-store.ts";
import { useSelectionInGame } from "#/renderer/selection-store-hooks.ts";

export type TakeOffSubmenuProps = {
  /** Whether units are selected, each stand a troop's, outside measure mode. */
  enabled: boolean;
  /** Takes the selected units off the table to `place`. */
  onTakeOff: (place: TakeOffPlace) => void;
};

type TakeOffStores = { store: GameStore; selection: SelectionStore };

// req: army.menu
/** Applies one `army.take-off` of the selected units; pruning then empties the selection. */
export function takeOffSelected({ store, selection }: TakeOffStores, place: TakeOffPlace): void {
  const command = takeOffCommand(selection.getSelection(), store.getState(), place);
  if (command !== null) {
    store.dispatch(command);
  }
}

// req: army.menu
/** The "Take off the table" submenu's state, following the selection and the game. */
export function useTakeOffSubmenu(
  stores: TakeOffStores,
  { measureOn }: { measureOn: boolean },
): TakeOffSubmenuProps {
  const enabled = useSelectionInGame(stores.selection, stores.store, (view, state) =>
    takeOffEnabled(view.selection, state, { measureOn }),
  );
  return { enabled, onTakeOff: (place) => takeOffSelected(stores, place) };
}

// req: army.menu
/** The "Edit" menu's "Take off the table" submenu: "Back to reserve" and "Set aside". */
export function TakeOffSubmenu({ enabled, onTakeOff }: TakeOffSubmenuProps) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={!enabled}>Take off the table</DropdownMenuSubTrigger>
      {enabled && (
        <DropdownMenuSubContent>
          <DropdownMenuItem onSelect={() => onTakeOff("reserve")}>Back to reserve</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onTakeOff("aside")}>Set aside</DropdownMenuItem>
        </DropdownMenuSubContent>
      )}
    </DropdownMenuSub>
  );
}
