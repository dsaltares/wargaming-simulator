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
import { PACKS } from "#/logic/packs/index.ts";
import {
  NEW_UNIT_FILES,
  readUnitForm,
  type UnitFormFields,
  type UnitSpec,
  unitFormDefaults,
} from "#/logic/unit-form.ts";
import type { Units } from "#/logic/units.ts";
import { BaseFields, FormationFields, TextField } from "./unit-form-fields.tsx";

const DEFAULT_PRESET = "Square 25 mm";

type AddUnitDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The name the Name field starts with when the dialog opens. */
  defaultName: () => string;
  /** The units Chain and Spread are typed in. */
  units: Units;
  /** Called with the unit once "Add" closes the dialog. */
  onAdd: (unit: UnitSpec) => void;
};

function defaultBase() {
  const preset = PACKS.generic.bases.find(({ label }) => label === DEFAULT_PRESET);
  if (preset === undefined) {
    throw new Error("No base presets");
  }
  return preset.base;
}

// req: unit.add-dialog
/** The "Add unit" dialog: Name, Base, Stands and Formation. */
export function AddUnitDialog({
  open,
  onOpenChange,
  defaultName,
  units,
  onAdd,
}: AddUnitDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <AddUnitForm
          initial={() => unitFormDefaults(defaultName(), defaultBase(), units)}
          units={units}
          onAdd={(unit) => {
            onOpenChange(false);
            onAdd(unit);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function AddUnitForm({
  initial,
  units,
  onAdd,
}: {
  initial: () => UnitFormFields;
  units: Units;
  onAdd: (unit: UnitSpec) => void;
}) {
  const [fields, setFields] = useState(initial);
  const { errors, unit } = readUnitForm(fields, units);
  const props = {
    fields,
    errors,
    onChange: (changes: Partial<UnitFormFields>) => setFields({ ...fields, ...changes }),
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (unit !== null) {
      onAdd(unit);
    }
  };
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Add unit</DialogTitle>
        <DialogDescription>Its stands go at the centre of the view.</DialogDescription>
      </DialogHeader>
      <TextField field="name" label="Name" props={props} />
      <BaseFields props={props} />
      <TextField field="stands" label="Stands" props={props} />
      <FormationFields props={props} units={units} layoutSkirmish filesDefaults={NEW_UNIT_FILES} />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={unit === null}>
          Add
        </Button>
      </DialogFooter>
    </form>
  );
}
