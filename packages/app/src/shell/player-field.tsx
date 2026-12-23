import type { Player } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { useId } from "react";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";

// req: player.add-field
/** The Player field: the game's players by name, in order. */
export function PlayerField({
  players,
  seat,
  onChange,
}: {
  players: readonly Player[];
  seat: Seat;
  onChange: (seat: Seat) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Player</Label>
      <Select
        value={String(seat)}
        onValueChange={(value) => {
          const chosen = players.find((player) => String(player.seat) === value);
          if (chosen !== undefined) {
            onChange(chosen.seat);
          }
        }}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {players.map((player) => (
            <SelectItem key={player.seat} value={String(player.seat)}>
              {player.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
