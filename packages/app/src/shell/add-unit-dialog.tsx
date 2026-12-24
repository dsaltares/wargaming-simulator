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
import type { PlayerChoice } from "#/logic/player-field.ts";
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
import { PlayerField } from "./player-field.tsx";
import { TroopFields } from "./triumph/troop-form.tsx";
import { BaseFields, FormationFields, TextField } from "./unit-form-fields.tsx";

const DEFAULT_PRESETS: Partial<Record<GameId, string>> = { generic: "Square 25 mm" };

type AddUnitDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The name the Name field starts with when the dialog opens. */
  defaultName: () => string;
  /** The players the Player field offers and the one it starts at when the dialog opens. */
  playerChoice: () => PlayerChoice;
  /** The units Chain and Spread are typed in. */
  units: UnitsChoice;
  /** The game's pack: its bases, or its troop types. */
  pack: Pack;
  /** Whether the "Deployment" card shows: new units then go in their player's place, not at the centre of the view. */
  deploying: boolean;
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
/**
 * The "Add unit" dialog: Name, Player, Base, Stands and Formation; Player and the troop fields in a
 * pack with troop types.
 */
export function AddUnitDialog({
  open,
  onOpenChange,
  defaultName,
  playerChoice,
  units,
  pack,
  deploying,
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
      <DialogContent
        className="sm:max-w-sm"
        // Radix warns about a dialog without a description unless this is undefined.
        {...(deploying ? { "aria-describedby": undefined } : {})}
      >
        {pack.troops.length > 0 ? (
          <AddTroopsForm
            playerChoice={playerChoice}
            pack={pack}
            deploying={deploying}
            onAdd={closeThen(onAddTroops)}
          />
        ) : (
          <AddUnitForm
            playerChoice={playerChoice}
            initial={(seat) => unitFormDefaults(defaultName(), seat, defaultBase(pack), units)}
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
  playerChoice: () => PlayerChoice;
  initial: (seat: PlayerChoice["seat"]) => UnitFormFields;
  pack: Pack;
  onAdd: (unit: UnitSpec) => void;
};

// The content unmounts when the dialog closes, so each opening reads the players afresh.
function useUnitForm(playerChoice: () => PlayerChoice, initial: FormProps["initial"]) {
  const [{ players, seat }] = useState(playerChoice);
  const [fields, setFields] = useState(() => initial(seat));
  return {
    players,
    fields,
    onChange: (changes: Partial<UnitFormFields>) => setFields({ ...fields, ...changes }),
  };
}

function AddUnitFormShell<T>({
  value,
  deploying = false,
  onAdd,
  children,
}: {
  /** What "Add" adds; null disables it. */
  value: T | null;
  deploying?: boolean;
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
        {deploying ? null : (
          <DialogDescription>Its stands go at the centre of the view.</DialogDescription>
        )}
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

// req: pack.add-unit, camp.fields, player.add-field
function AddTroopsForm({
  playerChoice,
  pack,
  deploying,
  onAdd,
}: Pick<FormProps, "playerChoice" | "pack"> & {
  deploying: boolean;
  onAdd: (adds: TroopOrCamp) => void;
}) {
  const [{ players, seat }] = useState(playerChoice);
  const [fields, setFields] = useState(() => troopFormDefaults(seat, pack.troops));
  const { errors, adds } = readTroopForm(fields);
  return (
    <AddUnitFormShell value={adds} deploying={deploying} onAdd={onAdd}>
      <TroopFields
        fields={fields}
        errors={errors}
        onChange={(changes: Partial<TroopFormFields>) => setFields({ ...fields, ...changes })}
        players={players}
        troops={pack.troops}
        camps={pack.camps}
      />
    </AddUnitFormShell>
  );
}

// req: unit.add-dialog, player.add-field
function AddUnitForm(props: FormProps & { units: UnitsChoice }) {
  const { playerChoice, initial, units, pack, onAdd } = props;
  const { players, fields, onChange } = useUnitForm(playerChoice, initial);
  const { errors, unit } = readUnitForm(fields, units);
  const fieldsProps = { fields, errors, onChange };
  return (
    <AddUnitFormShell value={unit} onAdd={onAdd}>
      <TextField field="name" label="Name" props={fieldsProps} />
      <PlayerField
        players={players}
        seat={fields.player}
        onChange={(player) => onChange({ player })}
      />
      <BaseFields props={fieldsProps} pack={pack} />
      <TextField field="stands" label="Stands" props={fieldsProps} />
      <FormationFields
        props={fieldsProps}
        units={units}
        layoutSkirmish
        filesDefaults={NEW_UNIT_FILES}
      />
    </AddUnitFormShell>
  );
}
