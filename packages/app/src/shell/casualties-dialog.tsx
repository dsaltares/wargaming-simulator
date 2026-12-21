import type { Unit } from "@wargaming/core/model/unit.ts";
import { type FormEvent, useId, useState } from "react";
import { Button } from "#/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import { casualtiesForm } from "#/logic/casualties.ts";

type CasualtiesDialogProps = {
  /** The unit that takes the casualties; the dialog is open while it is set. */
  unit: Unit | null;
  onClose: () => void;
  /** Called with the count once "Remove" closes the dialog. */
  onRemove: (unit: Unit, count: number) => void;
};

// req: unit.casualties-dialog
/** The "Remove casualties" dialog: a Casualties count, default 1, taken from the unit's rear. */
export function CasualtiesDialog({ unit, onClose, onRemove }: CasualtiesDialogProps) {
  return (
    <Dialog open={unit !== null} onOpenChange={(open) => open || onClose()}>
      <DialogContent className="sm:max-w-sm">
        {unit === null ? null : (
          <CasualtiesForm
            unit={unit}
            onRemove={(count) => {
              onClose();
              onRemove(unit, count);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

// req: unit.casualties-dialog
function CasualtiesForm({ unit, onRemove }: { unit: Unit; onRemove: (count: number) => void }) {
  const id = useId();
  const [text, setText] = useState("1");
  const { error, count } = casualtiesForm(text, unit.standIds.length);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (count !== null) {
      onRemove(count);
    }
  };
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Remove casualties</DialogTitle>
        <DialogDescription>Remove stands from the rear of "{unit.name}".</DialogDescription>
      </DialogHeader>
      <div className="grid gap-2">
        <Label htmlFor={id}>Casualties</Label>
        <Input
          id={id}
          type="text"
          value={text}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : `${id}-error`}
          onChange={(event) => setText(event.target.value)}
        />
        {error === null ? null : (
          <p id={`${id}-error`} className="text-destructive text-sm">
            {error}
          </p>
        )}
      </div>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={count === null}>
          Remove
        </Button>
      </DialogFooter>
    </form>
  );
}
