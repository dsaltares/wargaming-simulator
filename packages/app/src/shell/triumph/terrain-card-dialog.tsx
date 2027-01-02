import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import type { GameStore } from "@wargaming/core/game-store.ts";
import { useId } from "react";
import { Button } from "#/components/ui/button.tsx";
import { Checkbox } from "#/components/ui/checkbox.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog.tsx";
import { Label } from "#/components/ui/label.tsx";
import { type TerrainCardStore, useTerrainCard } from "#/renderer/triumph/terrain-card-store.ts";
import { TerrainCardSvg } from "./terrain-card-svg.tsx";
import { drawCard } from "./terrain-rolls.ts";

export type TerrainCardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The game whose dice log the draw's roll goes to. */
  store: GameStore;
  /** The current card, and whether it is shown on the table. */
  cards: TerrainCardStore;
  /** Where the draw's dice are drawn from. */
  random: RandomSource;
};

// req: card.dialog, online.disconnected
/** The "Terrain card" dialog: the current card, "Draw a card", "Turn the card" and "Show on the table". */
export function TerrainCardDialog(props: TerrainCardDialogProps) {
  const { open, onOpenChange, store, cards, random } = props;
  const { card, shown } = useTerrainCard(cards);
  const showId = useId();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Terrain card</DialogTitle>
          <DialogDescription>The card shows where the terrain pieces go.</DialogDescription>
        </DialogHeader>
        {card === null ? (
          <p className="py-8 text-center text-muted-foreground">No card drawn yet.</p>
        ) : (
          <TerrainCardSvg current={card} />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const drawn = drawCard(store, random);
              if (drawn !== null) {
                cards.setCard(drawn);
              }
            }}
          >
            Draw a card
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={card === null}
            onClick={() => card !== null && cards.setCard({ ...card, turned: !card.turned })}
          >
            Turn the card
          </Button>
          <div className="flex items-center gap-2 sm:ml-auto">
            <Checkbox
              id={showId}
              checked={shown}
              disabled={card === null}
              onCheckedChange={(state) => cards.setShown(state === true)}
            />
            <Label htmlFor={showId}>Show on the table</Label>
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
