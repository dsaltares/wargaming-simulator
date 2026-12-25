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
import type { UnitFormFields } from "#/logic/formation-form.ts";
import type { Pack } from "#/logic/packs/pack.ts";
import type { PlayerChoice } from "#/logic/player-field.ts";
import {
  readTroopForm,
  type TroopFormFields,
  type TroopOrCamp,
  troopFormStart,
} from "#/logic/triumph/troop-form.ts";
import {
  NEW_UNIT_FILES,
  readUnitForm,
  type UnitSpec,
  unitFormDefaults,
} from "#/logic/unit-form.ts";
import type { UnitsChoice } from "#/logic/units.ts";
import type { AddUnitOpening, AddUnitStart } from "#/renderer/add-unit-store.ts";
import { PlayerField } from "./player-field.tsx";
import { TroopFields } from "./triumph/troop-form.tsx";
import { BaseFields, FormationFields, UnitTextField } from "./unit-form-fields.tsx";

const DEFAULT_PRESETS: Partial<Record<GameId, string>> = { generic: "Square 25 mm" };

type AddUnitDialogProps = {
  /** How the dialog starts, and where the focus goes when it closes. */
  opening: AddUnitOpening;
  onClose: () => void;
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

// req: battle.add
function returnFocus(opener: HTMLElement | null) {
  return (event: Event) => {
    if (opener !== null) {
      event.preventDefault();
      opener.focus();
    }
  };
}

// req: unit.add-dialog, pack.add-unit, battle.add
/**
 * The "Add unit" dialog: Name, Player, Base, Stands and Formation; Player and the troop fields in a
 * pack with troop types.
 */
export function AddUnitDialog({
  opening,
  onClose,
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
      onClose();
      add(value);
    };
  const { start, opener } = opening;
  return (
    <Dialog open={start !== null} onOpenChange={(open) => open || onClose()}>
      <DialogContent
        className="sm:max-w-sm"
        onCloseAutoFocus={returnFocus(opener)}
        // Radix warns about a dialog without a description unless this is undefined.
        {...(deploying ? { "aria-describedby": undefined } : {})}
      >
        {pack.troops.length > 0 ? (
          <AddTroopsForm
            playerChoice={playerChoice}
            start={start ?? "unit"}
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

// req: pack.add-unit, camp.fields, player.add-field, battle.add
function AddTroopsForm({
  playerChoice,
  start,
  pack,
  deploying,
  onAdd,
}: Pick<FormProps, "playerChoice" | "pack"> & {
  deploying: boolean;
  start: AddUnitStart;
  onAdd: (adds: TroopOrCamp) => void;
}) {
  const [{ players, seat }] = useState(playerChoice);
  const [fields, setFields] = useState(() =>
    troopFormStart(seat, pack.troops, start === "unit" ? null : start),
  );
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
      <UnitTextField field="name" label="Name" props={fieldsProps} />
      <PlayerField
        players={players}
        seat={fields.player}
        onChange={(player) => onChange({ player })}
      />
      <BaseFields props={fieldsProps} pack={pack} />
      <UnitTextField field="stands" label="Stands" props={fieldsProps} />
      <FormationFields
        props={fieldsProps}
        units={units}
        layoutSkirmish
        filesDefaults={NEW_UNIT_FILES}
      />
    </AddUnitFormShell>
  );
}
