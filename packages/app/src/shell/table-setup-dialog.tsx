import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Table } from "@wargaming/core/model/game-state.ts";
import { nanoid } from "nanoid";
import { type FormEvent, useId, useState } from "react";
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
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import type { Pack } from "#/logic/packs/pack.ts";
import {
  canApply,
  type DeploymentChoice,
  fieldErrors,
  initialForm,
  keepAvailable,
  mirrorEnabled,
  packMapGroups,
  packSizePresets,
  reduceForm,
  type SizeChoice,
  setupCommand,
  type TableSetupForm,
  type TableSetupFormEvent,
  widthEnabled,
} from "#/logic/table-setup-form.ts";
import type { Units } from "#/logic/units.ts";
import { usePack } from "#/renderer/pack-hooks.ts";

export const OFF_TABLE_MESSAGE = "Some pieces would be off the table. Move them first.";

export type TableSetupDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The game whose table size and deployment the dialog sets up. */
  store: GameStore;
  /** The units Width and Depth are typed in. */
  units: Units;
  /** Called when "Apply" applies a setup with a deployment. */
  onDeploymentApplied: () => void;
  /** Returns the camera to the initial overview, after an apply that changes the size. */
  onResize: () => void;
};

// req: setup.dialog
/** The "Table setup" dialog: the table's size and deployment, applied together by "Apply". */
export function TableSetupDialog({ open, onOpenChange, ...props }: TableSetupDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <SetupForm {...props} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

type SetupFormProps = Omit<TableSetupDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
};

function sameSize(a: Table, b: Table): boolean {
  return a.width === b.width && a.depth === b.depth;
}

// req: setup.dialog-apply, deploy.show, setup.view
function SetupForm({ store, units, onDeploymentApplied, onResize, onClose }: SetupFormProps) {
  const [game] = useState(() => store.getState());
  const pack = usePack(store);
  const [form, setForm] = useState(() => initialForm(game, units));
  const [offTable, setOffTable] = useState(false);
  const change = (event: TableSetupFormEvent) => {
    setForm((current) => reduceForm(current, event));
    setOffTable(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canApply(form, units)) {
      return;
    }
    const before = store.getState().table;
    const args = setupCommand(form, store.getState(), units, nanoid);
    const result = args === null ? null : store.dispatch({ type: "table.setup", args });
    if (result?.ok && args?.deployment !== undefined) {
      onDeploymentApplied();
    }
    if (result === null || result.ok) {
      if (!sameSize(before, store.getState().table)) {
        onResize();
      }
      onClose();
    } else {
      setOffTable(result.error.code === "off-table");
    }
  };
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Table setup</DialogTitle>
        <DialogDescription>Choose the table's size and deployment.</DialogDescription>
      </DialogHeader>
      <SetupFields
        form={form}
        units={units}
        pack={pack}
        hasDeployment={keepAvailable(game)}
        change={change}
      />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={!canApply(form, units)}>
          Apply
        </Button>
      </DialogFooter>
      {offTable ? (
        <p role="alert" className="text-destructive text-sm">
          {OFF_TABLE_MESSAGE}
        </p>
      ) : null}
    </form>
  );
}

type FieldsProps = {
  form: TableSetupForm;
  units: Units;
  /** The game's pack, whose sizes and maps the dialog offers. */
  pack: Pack;
  /** Whether the game has a deployment, which "Keep current" keeps. */
  hasDeployment: boolean;
  change: (event: TableSetupFormEvent) => void;
};

// req: setup.dialog, setup.dialog-validation
function SetupFields({ form, units, pack, hasDeployment, change }: FieldsProps) {
  const errors = fieldErrors(form, units);
  const custom = widthEnabled(form);
  return (
    <>
      <SizeField
        value={form.size}
        pack={pack}
        onChange={(size) => change({ type: "size", size, units })}
      />
      <div className="grid grid-cols-2 gap-4">
        <LengthField
          label="Width"
          value={form.width}
          error={errors.width}
          enabled={custom}
          units={units}
          onChange={(text) => change({ type: "width", text })}
        />
        <LengthField
          label="Depth"
          value={form.depth}
          error={errors.depth}
          enabled={custom}
          units={units}
          onChange={(text) => change({ type: "depth", text })}
        />
      </div>
      <DeploymentField
        value={form.deployment}
        pack={pack}
        hasDeployment={hasDeployment}
        onChange={(deployment) => change({ type: "deployment", deployment, units })}
      />
      <MirrorField
        checked={form.mirror}
        enabled={mirrorEnabled(form)}
        onChange={(checked) => change({ type: "mirror", checked })}
      />
    </>
  );
}

type SizeFieldProps = {
  value: SizeChoice;
  pack: Pack;
  onChange: (size: SizeChoice) => void;
};

// req: pack.table-setup
function SizeField({ value, pack, onChange }: SizeFieldProps) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Size</Label>
      <Select value={value} onValueChange={(size) => onChange(size as SizeChoice)}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {packSizePresets(pack).map((preset) => (
            <SelectItem key={preset.id} value={preset.id}>
              {preset.name}
            </SelectItem>
          ))}
          {pack.customSize ? <SelectItem value="custom">Custom</SelectItem> : null}
        </SelectContent>
      </Select>
    </div>
  );
}

type LengthFieldProps = {
  label: string;
  value: string;
  error: string | undefined;
  enabled: boolean;
  units: Units;
  onChange: (text: string) => void;
};

function LengthField({ label, value, error, enabled, units, onChange }: LengthFieldProps) {
  const id = useId();
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="text"
          value={value}
          disabled={!enabled}
          aria-invalid={error !== undefined}
          aria-describedby={error === undefined ? undefined : `${id}-error`}
          onChange={(event) => onChange(event.target.value)}
        />
        <span className="text-muted-foreground text-sm">{units}</span>
      </div>
      {error === undefined ? null : (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

type DeploymentFieldProps = {
  value: DeploymentChoice;
  pack: Pack;
  hasDeployment: boolean;
  onChange: (deployment: DeploymentChoice) => void;
};

// req: setup.dialog, pack.table-setup
function DeploymentField({ value, pack, hasDeployment, onChange }: DeploymentFieldProps) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Deployment</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {hasDeployment ? <SelectItem value="keep">Keep current</SelectItem> : null}
          <SelectItem value="none">None</SelectItem>
          {packMapGroups(pack).map((group) => (
            <SelectGroup key={group.id}>
              <SelectLabel>{group.name}</SelectLabel>
              {group.maps.map((map) => (
                <SelectItem key={map.id} value={map.id}>
                  {map.name}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

type MirrorFieldProps = {
  checked: boolean;
  enabled: boolean;
  onChange: (checked: boolean) => void;
};

function MirrorField({ checked, enabled, onChange }: MirrorFieldProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        disabled={!enabled}
        onCheckedChange={(state) => onChange(state === true)}
      />
      <Label htmlFor={id}>Mirror</Label>
    </div>
  );
}
