import type { Seat } from "@wargaming/core/model/seat.ts";
import type { TroopTypeId } from "@wargaming/core/triumph/troop.ts";
import { toast } from "sonner";
import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { type ArmyRow, choiceOf, rowKey } from "#/logic/triumph/army-panel.ts";
import { TRIUMPH_PACK } from "#/logic/triumph/pack.ts";
import { groupRuns, TROOPS } from "#/logic/triumph/troops.ts";
import { type ArmiesStore, useChosen } from "#/renderer/triumph/armies-store.ts";
import { type AddUnitStores, NO_ROOM_MESSAGE } from "#/shell/add-unit.ts";
import { placeStands } from "./place-stands.ts";

type ChoiceButtonsProps = {
  rows: readonly ArmyRow[];
  seat: Seat;
  stores: AddUnitStores;
  armies: ArmiesStore;
};

// req: army.place-as
/** "Place as…": the pack's troop types under their groups' names. */
function PlaceAsMenu({
  disabled,
  onChoose,
}: {
  disabled: boolean;
  onChoose: (type: TroopTypeId) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled}>
          Place as…
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
        {groupRuns(TRIUMPH_PACK.troops).map(({ group, types }) => (
          <DropdownMenuGroup key={group}>
            <DropdownMenuLabel>{group}</DropdownMenuLabel>
            {types.map((type) => (
              <DropdownMenuItem key={type} onSelect={() => onChoose(type)}>
                {TROOPS[type].name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// req: army.choose, army.place-button, army.place-where, army.place-as
/** "<n> chosen, <points>" below a player's reserve, and what places the chosen stands. */
export function ChoiceButtons({ rows, seat, stores, armies }: ChoiceButtonsProps) {
  const choice = choiceOf(rows, useChosen(armies));
  const none = choice.standIds.length === 0;
  const place = (type?: TroopTypeId) => {
    const placing = { seat, standIds: choice.standIds, ...(type === undefined ? {} : { type }) };
    if (placeStands(stores, placing)) {
      armies.unchoose(rows.map(rowKey));
    } else {
      toast(NO_ROOM_MESSAGE);
    }
  };
  return (
    <div className="grid gap-2">
      <p>{choice.text}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={none} onClick={() => place()}>
          Place
        </Button>
        <PlaceAsMenu disabled={none} onChoose={place} />
      </div>
    </div>
  );
}
