import type { Stand } from "@wargaming/core/model/game-state.ts";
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
import { closeOrderAllowed } from "#/logic/formation-form.ts";
import {
  faceLocked,
  type ReformFormFields,
  type ReformSpec,
  readReformForm,
  redressShown,
  reformFilesDefaults,
  reformFormDefaults,
  reformStaggers,
  withReformChanges,
} from "#/logic/reform-form.ts";
import type { UnitsChoice } from "#/logic/units.ts";
import { FaceField, FormationFields, RedressField } from "./unit-form-fields.tsx";

/** A unit and its stands, as they were when the dialog opened. */
export type UnitToEdit = { unit: Unit; stands: readonly Stand[] };

type ReformDialogProps = {
  /** The unit to reform; the dialog is open while it is set. */
  editing: UnitToEdit | null;
  /** The units Chain and Spread are typed in. */
  units: UnitsChoice;
  onClose: () => void;
  /** Called with the reform once "Reform" closes the dialog. */
  onReform: (unit: Unit, reform: ReformSpec) => void;
};

// req: unit.formation-dialog
/** The "Reform" dialog: the Formation fields, starting from the unit's formation, then Face. */
export function ReformDialog({ editing, units, onClose, onReform }: ReformDialogProps) {
  return (
    <Dialog open={editing !== null} onOpenChange={(open) => open || onClose()}>
      <DialogContent className="sm:max-w-sm">
        {editing === null ? null : (
          <ReformForm
            editing={editing}
            units={units}
            onReform={(reform) => {
              onClose();
              onReform(editing.unit, reform);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

// req: unit.formation-dialog
// req: unit.reform-face
// req: unit.redress
// req: unit.mixed-bases
function ReformForm({
  editing: { unit, stands },
  units,
  onReform,
}: {
  editing: UnitToEdit;
  units: UnitsChoice;
  onReform: (reform: ReformSpec) => void;
}) {
  const [fields, setFields] = useState(() => reformFormDefaults(unit, stands, units));
  const { errors, reform } = readReformForm(unit, fields, stands, units);
  const onChange = (changes: Partial<ReformFormFields>) =>
    setFields(withReformChanges(unit, fields, changes));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (reform !== null) {
      onReform(reform);
    }
  };
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Reform</DialogTitle>
        <DialogDescription>
          How the {stands.length} stands of "{unit.name}" form up and face.
        </DialogDescription>
      </DialogHeader>
      <FormationFields
        props={{ fields, errors, onChange }}
        units={units}
        closeOrder={closeOrderAllowed(stands)}
        layoutSkirmish={reformStaggers(unit, fields)}
        filesDefaults={reformFilesDefaults(unit, stands)}
        skirmishOptions={
          redressShown(unit, fields) ? (
            <RedressField redress={fields.redress} onChange={(redress) => onChange({ redress })} />
          ) : null
        }
      />
      <FaceField
        face={fields.face}
        disabled={faceLocked(unit, fields)}
        onChange={(face) => onChange({ face })}
      />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={reform === null}>
          Reform
        </Button>
      </DialogFooter>
    </form>
  );
}
