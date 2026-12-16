import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { Formation, Unit } from "@wargaming/core/model/unit.ts";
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
import {
  closeOrderAllowed,
  type FormationFormFields,
  formationFilesDefaults,
  formationFormDefaults,
  laysOutSkirmish,
  readFormationForm,
} from "#/logic/unit-form.ts";
import type { Units } from "#/logic/units.ts";
import { FormationFields } from "./unit-form-fields.tsx";

/** A unit and its stands, as they were when the dialog opened. */
export type UnitToEdit = { unit: Unit; stands: readonly Stand[] };

type FormationDialogProps = {
  /** The unit to re-form; the dialog is open while it is set. */
  editing: UnitToEdit | null;
  /** The units Chain and Spread are typed in. */
  units: Units;
  onClose: () => void;
  /** Called with the new formation, and any `stagger`, once "Apply" closes the dialog. */
  onApply: (unit: Unit, formation: Formation, stagger?: number) => void;
};

// req: unit.formation-dialog
/** The "Formation" dialog: the Formation fields, starting from the unit's formation. */
export function FormationDialog({ editing, units, onClose, onApply }: FormationDialogProps) {
  return (
    <Dialog open={editing !== null} onOpenChange={(open) => open || onClose()}>
      <DialogContent className="sm:max-w-sm">
        {editing === null ? null : (
          <FormationForm
            editing={editing}
            units={units}
            onApply={(formation, stagger) => {
              onClose();
              onApply(editing.unit, formation, stagger);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

// req: unit.formation-dialog
// req: unit.mixed-bases
function FormationForm({
  editing: { unit, stands },
  units,
  onApply,
}: {
  editing: UnitToEdit;
  units: Units;
  onApply: (formation: Formation, stagger?: number) => void;
}) {
  const [fields, setFields] = useState(() => formationFormDefaults(unit, stands, units));
  const layoutSkirmish = laysOutSkirmish(unit);
  const { errors, formation, stagger } = readFormationForm(fields, stands, units, layoutSkirmish);
  const props = {
    fields,
    errors,
    onChange: (changes: Partial<FormationFormFields>) => setFields({ ...fields, ...changes }),
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (formation !== null) {
      onApply(formation, stagger);
    }
  };
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Formation</DialogTitle>
        <DialogDescription>
          How the {stands.length} stands of "{unit.name}" form up.
        </DialogDescription>
      </DialogHeader>
      <FormationFields
        props={props}
        units={units}
        closeOrder={closeOrderAllowed(stands)}
        layoutSkirmish={layoutSkirmish}
        filesDefaults={formationFilesDefaults(unit, stands)}
      />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={formation === null}>
          Apply
        </Button>
      </DialogFooter>
    </form>
  );
}
