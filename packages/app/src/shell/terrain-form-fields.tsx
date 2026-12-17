import { OUTLINES, type Outline } from "@wargaming/core/model/terrain-kinds.ts";
import { useId } from "react";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { OUTLINE_NAMES } from "#/logic/terrain-catalog.ts";
import type {
  AreaFormFields,
  PathFormFields,
  TerrainFormErrors,
  TerrainFormField,
} from "#/logic/terrain-form.ts";
import type { Units } from "#/logic/units.ts";

/** An area's fields as typed, their messages, and a way to change them. */
export type AreaFieldsProps = {
  fields: AreaFormFields;
  errors: TerrainFormErrors;
  units: Units;
  onChange: (changes: Partial<AreaFormFields>) => void;
};

/** A path's Width as typed, its message, and a way to change it. */
export type PathFieldsProps = {
  fields: PathFormFields;
  errors: TerrainFormErrors;
  units: Units;
  onChange: (changes: Partial<PathFormFields>) => void;
};

type SizeFieldProps = {
  fields: Partial<Record<TerrainFormField, string>>;
  errors: TerrainFormErrors;
  units: Units;
  onChange: (changes: Partial<Record<TerrainFormField, string>>) => void;
};

function SizeField({
  field,
  label,
  props: { fields, errors, units, onChange },
}: {
  field: TerrainFormField;
  label: string;
  props: SizeFieldProps;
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
          value={fields[field] ?? ""}
          aria-invalid={error !== undefined}
          aria-describedby={error === undefined ? undefined : `${id}-error`}
          onChange={(event) => onChange({ [field]: event.target.value })}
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

function OutlineField({ props: { fields, onChange } }: { props: AreaFieldsProps }) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Outline</Label>
      <Select
        value={fields.outline}
        onValueChange={(chosen) => {
          const outline = OUTLINES.find((value) => value === chosen);
          if (outline !== undefined) {
            onChange({ outline });
          }
        }}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {OUTLINES.map((outline: Outline) => (
            <SelectItem key={outline} value={outline}>
              {OUTLINE_NAMES[outline]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// req: gallery.area
/** Outline, Width, Depth and, for a hill, Height, in the chosen units: the gallery's and "Edit terrain"'s. */
export function AreaFields({ props }: { props: AreaFieldsProps }) {
  return (
    <>
      <OutlineField props={props} />
      <SizeField field="width" label="Width" props={props} />
      <SizeField field="depth" label="Depth" props={props} />
      {props.fields.height === undefined ? null : (
        <SizeField field="height" label="Height" props={props} />
      )}
    </>
  );
}

// req: gallery.path
/** A path's Width in the chosen units: the gallery's and "Edit terrain"'s. */
export function PathFields({ props }: { props: PathFieldsProps }) {
  return (
    <SizeField
      field="width"
      label="Width"
      props={{ ...props, onChange: ({ width }) => props.onChange({ width }) }}
    />
  );
}
