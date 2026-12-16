import type { Stand } from "@wargaming/core/model/game-state.ts";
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
  type GroupSpec,
  groupFormDefaults,
  readGroupForm,
} from "#/logic/unit-form.ts";
import type { Units } from "#/logic/units.ts";
import { FormationFields, TextField } from "./unit-form-fields.tsx";

type GroupDialogProps = {
  /** Whether the selection covers at least two stands outside measure mode. */
  enabled: boolean;
  /** The name the Name field starts with when the dialog opens. */
  defaultName: () => string;
  /** The stands the selection covers, read when the dialog opens. */
  selectedStands: () => readonly Stand[];
  /** The units Chain and Spread are typed in. */
  units: Units;
  /** Called with the new unit's name and formation once "Group" closes the dialog. */
  onGroup: (group: GroupSpec) => void;
};

// req: unit.group-dialog
/** The "Group" toolbar button and its dialog: Name and Formation for the selected stands. */
export function GroupDialog({
  enabled,
  defaultName,
  selectedStands,
  units,
  onGroup,
}: GroupDialogProps) {
  const [stands, setStands] = useState<readonly Stand[] | null>(null);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        disabled={!enabled}
        onClick={() => setStands(selectedStands())}
      >
        Group
      </Button>
      <Dialog open={stands !== null} onOpenChange={(open) => open || setStands(null)}>
        <DialogContent className="sm:max-w-sm">
          {stands === null ? null : (
            <GroupForm
              initial={() => groupFormDefaults(defaultName(), stands, units)}
              stands={stands}
              units={units}
              onGroup={(group) => {
                setStands(null);
                onGroup(group);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// req: unit.group-dialog
// req: unit.mixed-bases
function GroupForm({
  initial,
  stands,
  units,
  onGroup,
}: {
  initial: () => FormationFormFields;
  stands: readonly Stand[];
  units: Units;
  onGroup: (group: GroupSpec) => void;
}) {
  const [fields, setFields] = useState(initial);
  const { errors, group } = readGroupForm(fields, stands, units);
  const props = {
    fields,
    errors,
    onChange: (changes: Partial<FormationFormFields>) => setFields({ ...fields, ...changes }),
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (group !== null) {
      onGroup(group);
    }
  };
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Group</DialogTitle>
        <DialogDescription>The {stands.length} selected stands become one unit.</DialogDescription>
      </DialogHeader>
      <TextField field="name" label="Name" props={props} />
      <FormationFields props={props} units={units} closeOrder={closeOrderAllowed(stands)} />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={group === null}>
          Group
        </Button>
      </DialogFooter>
    </form>
  );
}
