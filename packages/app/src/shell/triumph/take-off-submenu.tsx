import type { GameStore } from "@wargaming/core/game-store.ts";
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { type TakeOffPlace, takeOffCommand, takeOffPlaces } from "#/logic/triumph/take-off.ts";
import type { SelectionStore } from "#/renderer/selection-store.ts";
import { useSelectionInGame } from "#/renderer/selection-store-hooks.ts";

export type TakeOffSubmenuProps = {
  /** The places the selected units can go; none disables the submenu. */
  places: readonly TakeOffPlace[];
  /** Takes the selected units off the table to `place`. */
  onTakeOff: (place: TakeOffPlace) => void;
};

type TakeOffStores = { store: GameStore; selection: SelectionStore };

const PLACE_ITEMS: readonly { place: TakeOffPlace; label: string }[] = [
  { place: "lost", label: "Lost" },
  { place: "reserve", label: "Back to reserve" },
  { place: "aside", label: "Set aside" },
];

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
  const places = useSelectionInGame(stores.selection, stores.store, (view, state) =>
    takeOffPlaces(view.selection, state, { measureOn }),
  );
  return { places, onTakeOff: (place) => takeOffSelected(stores, place) };
}

// req: army.menu
/** The "Edit" menu's "Take off the table" submenu: "Lost", "Back to reserve" and "Set aside". */
export function TakeOffSubmenu({ places, onTakeOff }: TakeOffSubmenuProps) {
  const enabled = places.length > 0;
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={!enabled}>Take off the table</DropdownMenuSubTrigger>
      {enabled && (
        <DropdownMenuSubContent>
          {PLACE_ITEMS.map(({ place, label }) => (
            <DropdownMenuItem
              key={place}
              disabled={!places.includes(place)}
              onSelect={() => onTakeOff(place)}
            >
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuSubContent>
      )}
    </DropdownMenuSub>
  );
}
