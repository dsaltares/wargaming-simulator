import type { GameId } from "@wargaming/core/model/game-id.ts";
import { type FormEvent, type ReactNode, useState } from "react";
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
import type { Pack } from "#/logic/packs/pack.ts";
import {
  NEW_UNIT_FILES,
  readStandForm,
  readUnitForm,
  type UnitFormFields,
  type UnitSpec,
  unitFormDefaults,
} from "#/logic/unit-form.ts";
import type { UnitsChoice } from "#/logic/units.ts";
import { BaseFields, FormationFields, TextField } from "./unit-form-fields.tsx";

const DEFAULT_PRESETS: Partial<Record<GameId, string>> = { generic: "Square 25 mm" };

type AddUnitDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The name the Name field starts with when the dialog opens. */
  defaultName: () => string;
  /** The units Chain and Spread are typed in. */
  units: UnitsChoice;
  /** The game's pack: its bases, and whether units have formations. */
  pack: Pack;
  /** Called with the unit once "Add" closes the dialog. */
  onAdd: (unit: UnitSpec) => void;
};

// req: unit.add-dialog, pack.add-unit
function defaultBase(pack: Pack) {
  const preset =
    pack.bases.find(({ label }) => label === DEFAULT_PRESETS[pack.id]) ?? pack.bases[0];
  if (preset === undefined) {
    throw new Error("No base presets");
  }
  return preset.base;
}

// req: unit.add-dialog, pack.add-unit
/** The "Add unit" dialog: Name, Base, Stands and Formation; only Name and Base without formations. */
export function AddUnitDialog({
  open,
  onOpenChange,
  defaultName,
  units,
  pack,
  onAdd,
}: AddUnitDialogProps) {
  const initial = () => unitFormDefaults(defaultName(), defaultBase(pack), units);
  const add = (unit: UnitSpec) => {
    onOpenChange(false);
    onAdd(unit);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        {pack.formations ? (
          <AddUnitForm initial={initial} units={units} pack={pack} onAdd={add} />
        ) : (
          <AddStandForm initial={initial} pack={pack} onAdd={add} />
        )}
      </DialogContent>
    </Dialog>
  );
}

type FormProps = {
  initial: () => UnitFormFields;
  pack: Pack;
  onAdd: (unit: UnitSpec) => void;
};

function useUnitForm(initial: () => UnitFormFields) {
  const [fields, setFields] = useState(initial);
  return {
    fields,
    onChange: (changes: Partial<UnitFormFields>) => setFields({ ...fields, ...changes }),
  };
}

function AddUnitFormShell({
  unit,
  onAdd,
  children,
}: {
  unit: UnitSpec | null;
  onAdd: (unit: UnitSpec) => void;
  children: ReactNode;
}) {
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
      {children}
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

// req: pack.add-unit
function AddStandForm({ initial, pack, onAdd }: FormProps) {
  const { fields, onChange } = useUnitForm(initial);
  const { errors, unit } = readStandForm(fields);
  const props = { fields, errors, onChange };
  return (
    <AddUnitFormShell unit={unit} onAdd={onAdd}>
      <TextField field="name" label="Name" props={props} />
      <BaseFields props={props} pack={pack} />
    </AddUnitFormShell>
  );
}

function AddUnitForm({ initial, units, pack, onAdd }: FormProps & { units: UnitsChoice }) {
  const { fields, onChange } = useUnitForm(initial);
  const { errors, unit } = readUnitForm(fields, units);
  const props = { fields, errors, onChange };
  return (
    <AddUnitFormShell unit={unit} onAdd={onAdd}>
      <TextField field="name" label="Name" props={props} />
      <BaseFields props={props} pack={pack} />
      <TextField field="stands" label="Stands" props={props} />
      <FormationFields props={props} units={units} layoutSkirmish filesDefaults={NEW_UNIT_FILES} />
    </AddUnitFormShell>
  );
}
