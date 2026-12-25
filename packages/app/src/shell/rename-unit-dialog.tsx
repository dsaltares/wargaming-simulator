import type { Unit } from "@wargaming/core/model/unit.ts";
import { type FormEvent, useState } from "react";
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
import { readRenameForm } from "#/logic/group-form.ts";
import { UnitTextField } from "./unit-form-fields.tsx";

type RenameUnitDialogProps = {
  /** The unit to rename; the dialog is open while it is set. */
  unit: Unit | null;
  onClose: () => void;
  /** Called with the trimmed name once "Rename" closes the dialog. */
  onRename: (unit: Unit, name: string) => void;
};

// req: unit.rename-dialog
/** The "Rename unit" dialog: a Name field starting with the unit's name. */
export function RenameUnitDialog({ unit, onClose, onRename }: RenameUnitDialogProps) {
  return (
    <Dialog open={unit !== null} onOpenChange={(open) => open || onClose()}>
      <DialogContent className="sm:max-w-sm">
        {unit === null ? null : (
          <RenameForm
            unit={unit}
            onRename={(name) => {
              onClose();
              onRename(unit, name);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

// req: unit.rename-dialog
// req: unit.form-validation
function RenameForm({ unit, onRename }: { unit: Unit; onRename: (name: string) => void }) {
  const [fields, setFields] = useState({ name: unit.name });
  const { errors, name } = readRenameForm(fields.name);
  const props = {
    fields,
    errors,
    onChange: (changes: { name?: string }) => setFields({ name: changes.name ?? fields.name }),
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name !== null) {
      onRename(name);
    }
  };
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Rename unit</DialogTitle>
        <DialogDescription>Choose a new name for "{unit.name}".</DialogDescription>
      </DialogHeader>
      <UnitTextField field="name" label="Name" props={props} />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={name === null}>
          Rename
        </Button>
      </DialogFooter>
    </form>
  );
}
