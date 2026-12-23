import type { Player } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "#/components/ui/dropdown-menu.tsx";

export type PlayerSubmenuProps = {
  /** Whether a unit is selected outside measure mode. */
  enabled: boolean;
  /** The game's players, in order. */
  players: readonly Player[];
  /** The seat every selected unit belongs to; null when they don't share one. */
  marked: Seat | null;
  /** Gives the selected units to the player in `seat`; nothing when it is the marked seat. */
  onChoose: (seat: Seat) => void;
};

// req: player.menu
/** The "Edit" menu's "Player" submenu: the players by name, the selected units' player marked. */
export function PlayerSubmenu({ enabled, players, marked, onChoose }: PlayerSubmenuProps) {
  const onValueChange = (value: string) => {
    const player = players.find(({ seat }) => String(seat) === value);
    if (player !== undefined) {
      onChoose(player.seat);
    }
  };
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={!enabled}>Player</DropdownMenuSubTrigger>
      {enabled && (
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup
            value={marked === null ? "" : String(marked)}
            onValueChange={onValueChange}
          >
            {players.map(({ seat, name }) => (
              <DropdownMenuRadioItem key={seat} value={String(seat)}>
                {name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      )}
    </DropdownMenuSub>
  );
}
