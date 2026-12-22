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
  readTroopForm,
  type TroopFormFields,
  type TroopOrCamp,
  troopFormDefaults,
} from "#/logic/triumph/troop-form.ts";
import {
  NEW_UNIT_FILES,
  readUnitForm,
  type UnitFormFields,
  type UnitSpec,
  unitFormDefaults,
} from "#/logic/unit-form.ts";
import type { UnitsChoice } from "#/logic/units.ts";
import { TroopFields } from "./triumph/troop-form.tsx";
import { BaseFields, FormationFields, TextField } from "./unit-form-fields.tsx";

const DEFAULT_PRESETS: Partial<Record<GameId, string>> = { generic: "Square 25 mm" };

type AddUnitDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The name the Name field starts with when the dialog opens. */
  defaultName: () => string;
  /** The units Chain and Spread are typed in. */
  units: UnitsChoice;
  /** The game's pack: its bases, or its troop types. */
  pack: Pack;
  /** Called with the unit once "Add" closes the dialog. */
  onAdd: (unit: UnitSpec) => void;
  /** Called with the troops or the camp once "Add" closes the dialog, in a pack with troop types. */
  onAddTroops: (adds: TroopOrCamp) => void;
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
/** The "Add unit" dialog: Name, Base, Stands and Formation; the troop fields in a pack with troop types. */
export function AddUnitDialog({
  open,
  onOpenChange,
  defaultName,
  units,
  pack,
  onAdd,
  onAddTroops,
}: AddUnitDialogProps) {
  const closeThen =
    <T,>(add: (value: T) => void) =>
    (value: T) => {
      onOpenChange(false);
      add(value);
    };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        {pack.troops.length > 0 ? (
          <AddTroopsForm pack={pack} onAdd={closeThen(onAddTroops)} />
        ) : (
          <AddUnitForm
            initial={() => unitFormDefaults(defaultName(), defaultBase(pack), units)}
            units={units}
            pack={pack}
            onAdd={closeThen(onAdd)}
          />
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

function AddUnitFormShell<T>({
  value,
  onAdd,
  children,
}: {
  /** What "Add" adds; null disables it. */
  value: T | null;
  onAdd: (value: T) => void;
  children: ReactNode;
}) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value !== null) {
      onAdd(value);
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
        <Button type="submit" disabled={value === null}>
          Add
        </Button>
      </DialogFooter>
    </form>
  );
}

// req: pack.add-unit, camp.fields
function AddTroopsForm({ pack, onAdd }: { pack: Pack; onAdd: (adds: TroopOrCamp) => void }) {
  const [fields, setFields] = useState(() => troopFormDefaults(pack.troops));
  const { errors, adds } = readTroopForm(fields);
  return (
    <AddUnitFormShell value={adds} onAdd={onAdd}>
      <TroopFields
        fields={fields}
        errors={errors}
        onChange={(changes: Partial<TroopFormFields>) => setFields({ ...fields, ...changes })}
        troops={pack.troops}
        camps={pack.camps}
      />
    </AddUnitFormShell>
  );
}

function AddUnitForm({ initial, units, pack, onAdd }: FormProps & { units: UnitsChoice }) {
  const { fields, onChange } = useUnitForm(initial);
  const { errors, unit } = readUnitForm(fields, units);
  const props = { fields, errors, onChange };
  return (
    <AddUnitFormShell value={unit} onAdd={onAdd}>
      <TextField field="name" label="Name" props={props} />
      <BaseFields props={props} pack={pack} />
      <TextField field="stands" label="Stands" props={props} />
      <FormationFields props={props} units={units} layoutSkirmish filesDefaults={NEW_UNIT_FILES} />
    </AddUnitFormShell>
  );
}
