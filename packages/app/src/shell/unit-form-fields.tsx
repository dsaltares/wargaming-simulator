import type { Face } from "@wargaming/core/model/unit.ts";
import { Fragment, type ReactNode, useId } from "react";
import { Button } from "#/components/ui/button.tsx";
import { Checkbox } from "#/components/ui/checkbox.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import { RadioGroup, RadioGroupItem } from "#/components/ui/radio-group.tsx";
import { PACKS } from "#/logic/packs/index.ts";
import {
  type CustomShape,
  type FormationFormFields,
  type FormationType,
  MIXED_BASES_MESSAGE,
  type UnitFormErrors,
  type UnitFormField,
  type UnitFormFields,
  withFormation,
} from "#/logic/unit-form.ts";
import type { Units } from "#/logic/units.ts";

/** What every group of fields gets: the fields, their errors and a way to change them. */
export type FieldsProps<F extends FormationFormFields = UnitFormFields> = {
  fields: F;
  errors: UnitFormErrors;
  onChange: (changes: Partial<F>) => void;
};

/** What a text field needs of either form's props. */
type TextFieldProps = {
  fields: Partial<UnitFormFields>;
  errors: UnitFormErrors;
  onChange: (changes: Partial<UnitFormFields>) => void;
};

type Choice<T extends string> = { value: T; label: string; disabled?: boolean };

const SHAPES: readonly Choice<CustomShape>[] = [
  { value: "rect", label: "Rectangle" },
  { value: "round", label: "Round" },
  { value: "oval", label: "Oval" },
];

const FORMATIONS: readonly Choice<FormationType>[] = [
  { value: "close-order", label: "Close order" },
  { value: "skirmish", label: "Skirmish" },
];

const FACES: readonly Choice<Face>[] = [
  { value: "front", label: "Front" },
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
  { value: "back", label: "Back" },
];

const PRESET_GROUPS = [
  ...new Set(PACKS.generic.bases.flatMap(({ group }) => (group === undefined ? [] : [group]))),
];

const CUSTOM_LABEL = "Custom";

export function TextField({
  field,
  label,
  suffix,
  props: { fields, errors, onChange },
}: {
  field: UnitFormField;
  label: string;
  /** The unit the value is in, shown after the input. */
  suffix?: string;
  props: TextFieldProps;
}) {
  const id = useId();
  const error = errors[field];
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="text"
          value={String(fields[field] ?? "")}
          aria-invalid={error !== undefined}
          aria-describedby={error === undefined ? undefined : `${id}-error`}
          onChange={(event) => onChange({ [field]: event.target.value })}
        />
        {suffix === undefined ? null : (
          <span className="text-muted-foreground text-sm">{suffix}</span>
        )}
      </div>
      {error === undefined ? null : (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

function ChoiceField<T extends string>({
  label,
  choices,
  value,
  disabled = false,
  onChange,
}: {
  label: string;
  choices: readonly Choice<T>[];
  value: T;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <RadioGroup
      aria-label={label}
      className="flex gap-4"
      value={value}
      disabled={disabled}
      onValueChange={(chosen) => {
        const found = choices.find((choice) => choice.value === chosen);
        if (found !== undefined) {
          onChange(found.value);
        }
      }}
    >
      {choices.map((choice) => (
        <Label key={choice.value} htmlFor={`${id}-${choice.value}`} className="font-normal">
          <RadioGroupItem
            id={`${id}-${choice.value}`}
            value={choice.value}
            disabled={choice.disabled}
          />
          {choice.label}
        </Label>
      ))}
    </RadioGroup>
  );
}

// req: unit.bases
function baseLabel(base: UnitFormFields["base"]): string {
  return PACKS.generic.bases.find((preset) => preset.base === base)?.label ?? CUSTOM_LABEL;
}

// req: unit.bases
/** The Base picker: the presets under a heading per shape, then "Custom". */
function BasePicker({ props: { fields, onChange } }: { props: FieldsProps }) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Base</Label>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button id={id} type="button" variant="outline" className="justify-start">
            {baseLabel(fields.base)}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {PRESET_GROUPS.map((group) => (
            <Fragment key={group}>
              <DropdownMenuLabel>{group}</DropdownMenuLabel>
              <DropdownMenuGroup>
                {PACKS.generic.bases
                  .filter((preset) => preset.group === group)
                  .map((preset) => (
                    <DropdownMenuItem
                      key={preset.label}
                      onSelect={() => onChange({ base: preset.base })}
                    >
                      {preset.label}
                    </DropdownMenuItem>
                  ))}
              </DropdownMenuGroup>
            </Fragment>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => onChange({ base: "custom" })}>
            {CUSTOM_LABEL}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

// req: unit.add-dialog
/** The Base field: a preset, or "Custom" with a shape and its sizes in whole mm. */
export function BaseFields({ props }: { props: FieldsProps }) {
  const { fields, onChange } = props;
  if (fields.base !== "custom") {
    return <BasePicker props={props} />;
  }
  return (
    <>
      <BasePicker props={props} />
      <ChoiceField
        label="Shape"
        choices={SHAPES}
        value={fields.shape}
        onChange={(shape) => onChange({ shape })}
      />
      {fields.shape === "round" ? (
        <TextField field="diameter" label="Diameter" suffix="mm" props={props} />
      ) : (
        <>
          <TextField field="width" label="Width" suffix="mm" props={props} />
          <TextField field="depth" label="Depth" suffix="mm" props={props} />
        </>
      )}
    </>
  );
}

// req: unit.formation-fields
// req: unit.mixed-bases
/**
 * Formation: "Close order" with Files, or "Skirmish" with Chain and Spread in `units`, and Files
 * too with `layoutSkirmish`. Without `closeOrder`, "Close order" is disabled and the form says
 * why. With `filesDefaults`, choosing a formation resets Files to its default. `skirmishOptions`
 * show above Skirmish's fields.
 */
export function FormationFields({
  props,
  units,
  closeOrder = true,
  layoutSkirmish = false,
  filesDefaults,
  skirmishOptions,
}: {
  props: FieldsProps<FormationFormFields>;
  units: Units;
  closeOrder?: boolean;
  layoutSkirmish?: boolean;
  filesDefaults?: Readonly<Record<FormationType, string>>;
  skirmishOptions?: ReactNode;
}) {
  const { fields, onChange } = props;
  const choices = FORMATIONS.map((choice) =>
    choice.value === "close-order" ? { ...choice, disabled: !closeOrder } : choice,
  );
  return (
    <>
      <ChoiceField
        label="Formation"
        choices={choices}
        value={fields.formation}
        onChange={(formation) =>
          onChange(
            filesDefaults === undefined
              ? { formation }
              : withFormation(fields, formation, filesDefaults),
          )
        }
      />
      {closeOrder ? null : <p className="text-muted-foreground text-sm">{MIXED_BASES_MESSAGE}</p>}
      {fields.formation === "close-order" ? (
        <TextField field="files" label="Files" props={props} />
      ) : (
        <>
          {skirmishOptions}
          {layoutSkirmish ? <TextField field="files" label="Files" props={props} /> : null}
          <TextField field="chain" label="Chain" suffix={units} props={props} />
          <TextField field="spread" label="Spread" suffix={units} props={props} />
        </>
      )}
    </>
  );
}

// req: unit.reform-face
/** Face: "Front", "Left", "Right" or "Back", disabled while it is held at "Front". */
export function FaceField({
  face,
  disabled,
  onChange,
}: {
  face: Face;
  disabled: boolean;
  onChange: (face: Face) => void;
}) {
  return (
    <div className="grid gap-2">
      <span className="font-medium text-sm leading-none">Face</span>
      <ChoiceField
        label="Face"
        choices={FACES}
        value={face}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  );
}

// req: unit.redress
/** The "Redress the stands" checkbox. */
export function RedressField({
  redress,
  onChange,
}: {
  redress: boolean;
  onChange: (redress: boolean) => void;
}) {
  const id = useId();
  return (
    <Label htmlFor={id} className="font-normal">
      <Checkbox
        id={id}
        checked={redress}
        onCheckedChange={(checked) => onChange(checked === true)}
      />
      Redress the stands
    </Label>
  );
}
