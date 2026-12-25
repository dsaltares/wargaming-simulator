import { SIDES, type Side } from "@wargaming/core/triumph/battle.ts";
import { type Dispatch, useId } from "react";
import { Checkbox } from "#/components/ui/checkbox.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import {
  ARMY_FIELDS,
  type Army,
  type ArmyField,
  type ArmyFieldName,
  type ArmyInput,
  armyFields,
  type ChosenEntries,
  type Entry,
  inputFaction,
  type ArmyFields as ListArmyFields,
} from "#/logic/triumph/army-fields.ts";
import { edgeLabel } from "#/logic/triumph/battle-edges.ts";
import { TOPOGRAPHIES, TOPOGRAPHY_NAMES, type Topography } from "#/logic/triumph/terrain-rules.ts";
import { sideListName } from "#/logic/triumph/terrain-wizard.ts";
import { armiesFixed, RATINGS, type WizardAction } from "#/logic/triumph/terrain-wizard-state.ts";
import { Battlefield } from "./battlefield.tsx";
import { FactionField } from "./faction-field.tsx";
import { ImportListButton } from "./import-list-dialog.tsx";
import { NumberSelect, RollButton, RollResult, type StepProps } from "./wizard-controls.tsx";

/** What each player's group shows of their army as the wizard opens. */
export type SideArmy = { listName: string | undefined; replaces: string | null };

// req: tgen.armies, tgen.faction, tgen.topography, army.wizard
export function TopographyStep({
  state,
  dispatch,
  onRoll,
  armies,
}: StepProps & { armies: Record<Side, SideArmy> }) {
  const fixed = armiesFixed(state);
  return (
    <section aria-label="Topography" className="grid content-start gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {SIDES.map((side) => (
          <ArmyFields
            key={side}
            side={side}
            legend={edgeLabel(state.names, side)}
            input={state.armies[side]}
            player={state.names[side]}
            listName={sideListName(state, side, armies[side].listName)}
            replaces={armies[side].replaces}
            disabled={fixed}
            dispatch={dispatch}
          />
        ))}
      </div>
      <RollButton state={state} onRoll={onRoll} />
      <RollResult rolls={state.topography.rolls} names={state.names} />
      <Battlefield state={state} dispatch={dispatch} />
    </section>
  );
}

type ArmyFieldsProps = {
  side: Side;
  legend: string;
  input: ArmyInput;
  player: string;
  listName: string | undefined;
  replaces: string | null;
  disabled: boolean;
  dispatch: Dispatch<WizardAction>;
};

// req: tgen.armies, tgen.faction, army.wizard
/** A player's group: Faction and "Import list…", then the three fields it fills in, or that are typed without one. */
function ArmyFields(props: ArmyFieldsProps) {
  const { side, legend, input, disabled, dispatch } = props;
  const faction = inputFaction(input);
  return (
    <fieldset
      disabled={disabled}
      className="grid min-w-0 content-start gap-3 rounded-md border p-3"
    >
      <legend className="max-w-full break-words px-1 font-medium text-sm">{legend}</legend>
      <div className="grid gap-2">
        <span aria-hidden className="font-medium text-sm">
          Faction
        </span>
        <FactionField
          value={faction}
          onChange={(chosen) => dispatch({ type: "faction", side, faction: chosen })}
        />
      </div>
      <ListImport {...props} />
      {input.type === "typed" ? (
        <TypedFields
          army={input.army}
          disabled={disabled}
          onChange={(army) => dispatch({ type: "army", side, army })}
        />
      ) : (
        <ListFields
          fields={armyFields(input.faction)}
          chosen={input.chosen}
          disabled={disabled}
          onChoose={(field, index) => dispatch({ type: "entry", side, field, index })}
        />
      )}
    </fieldset>
  );
}

// req: army.wizard
/** "Import list…", which sets the player's Faction and keeps the list until the first roll, then "List: <list name>". */
function ListImport({ side, player, listName, replaces, disabled, dispatch }: ArmyFieldsProps) {
  return (
    <div className="grid justify-items-start gap-2">
      <ImportListButton
        playerName={player}
        replaces={replaces}
        disabled={disabled}
        onImport={(list) => dispatch({ type: "import", side, list })}
      />
      {listName === undefined ? null : <p className="break-words text-sm">List: {listName}</p>}
    </div>
  );
}

type TypedFieldsProps = { army: Army; disabled: boolean; onChange: (army: Army) => void };

// req: tgen.armies
function TypedFields({ army, disabled, onChange }: TypedFieldsProps) {
  const toggle = (topography: Topography, checked: boolean) => {
    const rest = army.topographies.filter((each) => each !== topography);
    onChange({ ...army, topographies: checked ? [...rest, topography] : rest });
  };
  return (
    <>
      <NumberSelect
        label="Invasion rating"
        value={army.invasion}
        options={RATINGS}
        disabled={disabled}
        onChange={(invasion) => onChange({ ...army, invasion })}
      />
      <NumberSelect
        label="Maneuver rating"
        value={army.maneuver}
        options={RATINGS}
        disabled={disabled}
        onChange={(maneuver) => onChange({ ...army, maneuver })}
      />
      <fieldset className="grid gap-2">
        <legend className="mb-2 font-medium text-sm">Home topography</legend>
        <div className="grid grid-cols-2 gap-2">
          {TOPOGRAPHIES.map((topography) => (
            <TopographyBox
              key={topography}
              topography={topography}
              checked={army.topographies.includes(topography)}
              disabled={disabled}
              onChange={(checked) => toggle(topography, checked)}
            />
          ))}
        </div>
      </fieldset>
    </>
  );
}

const FIELD_LABELS: Record<ArmyFieldName, string> = {
  invasion: "Invasion rating",
  maneuver: "Maneuver rating",
  home: "Home topography",
};

type ListFieldsProps = {
  fields: ListArmyFields;
  chosen: ChosenEntries;
  disabled: boolean;
  onChoose: (field: ArmyFieldName, index: number) => void;
};

// req: tgen.faction
function ListFields({ fields, chosen, disabled, onChoose }: ListFieldsProps) {
  return (
    <>
      {ARMY_FIELDS.map((name) => (
        <EntryField
          key={name}
          label={FIELD_LABELS[name]}
          field={fields[name]}
          chosen={chosen[name]}
          disabled={disabled}
          onChoose={(index) => onChoose(name, index)}
        />
      ))}
    </>
  );
}

type EntryFieldProps = {
  label: string;
  field: ArmyField<unknown>;
  chosen: number | null;
  disabled: boolean;
  onChoose: (index: number) => void;
};

// req: tgen.faction
/** The list's only entry, shown and not editable, or its entries to choose from. */
function EntryField({ label, field, chosen, disabled, onChoose }: EntryFieldProps) {
  const id = useId();
  if (field.type === "typed") {
    return null;
  }
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {field.type === "fixed" ? (
        <output id={id} className="break-words text-sm">
          {field.entry.text}
        </output>
      ) : (
        <EntrySelect
          id={id}
          entries={field.entries}
          chosen={chosen}
          disabled={disabled}
          onChoose={onChoose}
        />
      )}
    </div>
  );
}

type EntrySelectProps = {
  id: string;
  entries: readonly Entry<unknown>[];
  chosen: number | null;
  disabled: boolean;
  onChoose: (index: number) => void;
};

function EntrySelect({ id, entries, chosen, disabled, onChoose }: EntrySelectProps) {
  const text = chosen === null ? null : entries[chosen]?.text;
  return (
    <Select
      value={chosen === null ? "" : String(chosen)}
      disabled={disabled}
      onValueChange={(index) => onChoose(Number(index))}
    >
      <SelectTrigger id={id} className="h-auto min-h-9 whitespace-normal text-left">
        <SelectValue placeholder="Choose…">{text}</SelectValue>
      </SelectTrigger>
      <SelectContent className="max-w-(--radix-select-trigger-width)">
        {entries.map((entry, index) => (
          <SelectItem key={entry.text} value={String(index)}>
            {entry.text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

type TopographyBoxProps = {
  topography: Topography;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
};

function TopographyBox({ topography, checked, disabled, onChange }: TopographyBoxProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(state) => onChange(state === true)}
      />
      <Label htmlFor={id}>{TOPOGRAPHY_NAMES[topography]}</Label>
    </div>
  );
}
