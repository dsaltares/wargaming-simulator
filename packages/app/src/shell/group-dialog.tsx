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
import { closeOrderAllowed } from "#/logic/formation-form.ts";
import {
  type GroupFormFields,
  type GroupSpec,
  groupFormDefaults,
  readGroupForm,
} from "#/logic/group-form.ts";
import type { UnitsChoice } from "#/logic/units.ts";
import { FormationFields, UnitTextField } from "./unit-form-fields.tsx";

type GroupDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The name the Name field starts with when the dialog opens. */
  defaultName: () => string;
  /** The stands the selection covers, read when the dialog opens. */
  selectedStands: () => readonly Stand[];
  /** The units Chain and Spread are typed in. */
  units: UnitsChoice;
  /** Called with the new unit's name and formation once "Group" closes the dialog. */
  onGroup: (group: GroupSpec) => void;
};

// req: unit.group-dialog
/** The "Group" dialog: Name and Formation for the selected stands. */
export function GroupDialog({
  open,
  onOpenChange,
  defaultName,
  selectedStands,
  units,
  onGroup,
}: GroupDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <GroupForm
          defaultName={defaultName}
          selectedStands={selectedStands}
          units={units}
          onGroup={(group) => {
            onOpenChange(false);
            onGroup(group);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// req: unit.group-dialog
// req: unit.mixed-bases
function GroupForm({
  defaultName,
  selectedStands,
  units,
  onGroup,
}: Omit<GroupDialogProps, "open" | "onOpenChange">) {
  // The form mounts as the dialog opens: the stands are read once, then kept.
  const [stands] = useState(selectedStands);
  const [fields, setFields] = useState(() => groupFormDefaults(defaultName(), stands, units));
  const { errors, group } = readGroupForm(fields, stands, units);
  const props = {
    fields,
    errors,
    onChange: (changes: Partial<GroupFormFields>) => setFields({ ...fields, ...changes }),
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
      <UnitTextField field="name" label="Name" props={props} />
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
