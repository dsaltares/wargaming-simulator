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
import type { AppliedStore } from "#/renderer/applied-store.ts";
import { useIsRolling } from "#/renderer/game-store-hooks.ts";
import { type TerrainCardStore, useTerrainCard } from "#/renderer/triumph/terrain-card-store.ts";
import { RollingStatus } from "#/shell/rolling-status.tsx";
import type { RollingStore } from "#/shell/rolling-store.ts";
import { TerrainCardSvg } from "./terrain-card-svg.tsx";
import { drawCurrentCard } from "./terrain-rolls.ts";

export type TerrainCardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The game whose dice log the draw's roll goes to. */
  store: AppliedStore;
  /** The current card, and whether it is shown on the table. */
  cards: TerrainCardStore;
  /** Set at a shared table, where the draw's dice can be slow to arrive. */
  rolling?: RollingStore;
};

// req: card.dialog, online.disconnected, online.dialog-rolls
/** The "Terrain card" dialog: the current card, "Draw a card", "Turn the card" and "Show on the table". */
export function TerrainCardDialog(props: TerrainCardDialogProps) {
  const { open, onOpenChange, store, cards, rolling } = props;
  const { card, shown } = useTerrainCard(cards);
  const rollingNow = useIsRolling(store);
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
            disabled={rollingNow}
            onClick={() => drawCurrentCard(store, cards)}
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
        {rolling ? <RollingStatus rolling={rolling} /> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
