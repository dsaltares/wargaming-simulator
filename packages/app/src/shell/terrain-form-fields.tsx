import type { TableEdge } from "@wargaming/core/model/terrain-edge.ts";
import type { Outline } from "@wargaming/core/model/terrain-kinds.ts";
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
import {
  type AreaFormFields,
  type CoastFormFields,
  EDGE_NAMES,
  type PathFormFields,
  type TerrainFormErrors,
  type TerrainFormField,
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

/** A coast's Depth as typed, its message, and a way to change it. */
export type CoastFieldsProps = {
  fields: CoastFormFields;
  errors: TerrainFormErrors;
  units: Units;
  onChange: (changes: Partial<CoastFormFields>) => void;
};

export type SizeFieldProps = {
  fields: Partial<Record<TerrainFormField, string>>;
  errors: TerrainFormErrors;
  units: Units;
  onChange: (changes: Partial<Record<TerrainFormField, string>>) => void;
};

// req: gallery.area
/** One number of a terrain form in the chosen units, with its message. */
export function SizeField({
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

// req: gallery.area
/** The outlines the field offers; a `shore` belongs to a coast alone. */
const OFFERED_OUTLINES: readonly Outline[] = [
  "oval",
  "rounded-rect",
  "blob-1",
  "blob-2",
  "blob-3",
  "half-oval",
];

// req: gallery.area
/** The Outline field, offering `outlines`. */
export function OutlineField({
  outline,
  outlines,
  onChange,
}: {
  outline: Outline;
  outlines: readonly Outline[];
  onChange: (outline: Outline) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Outline</Label>
      <Select
        value={outline}
        onValueChange={(chosen) => {
          const found = outlines.find((value) => value === chosen);
          if (found !== undefined) {
            onChange(found);
          }
        }}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {outlines.map((value) => (
            <SelectItem key={value} value={value}>
              {OUTLINE_NAMES[value]}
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
      <OutlineField
        outline={props.fields.outline}
        outlines={OFFERED_OUTLINES}
        onChange={(outline) => props.onChange({ outline })}
      />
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

// req: gallery.coast, terrain-edit.dialog
/** A coast's Depth in the chosen units: the gallery's and "Edit terrain"'s. */
export function CoastFields({ props }: { props: CoastFieldsProps }) {
  return (
    <SizeField
      field="depth"
      label="Depth"
      props={{ ...props, onChange: ({ depth }) => props.onChange({ depth }) }}
    />
  );
}

// req: gallery.coast
/** The table edge a new coast lies on, among the edges offered. */
export function EdgeField({
  edge,
  edges,
  onChange,
}: {
  edge: TableEdge;
  edges: readonly TableEdge[];
  onChange: (edge: TableEdge) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Edge</Label>
      <Select
        value={edge}
        onValueChange={(chosen) => {
          const found = edges.find((value) => value === chosen);
          if (found !== undefined) {
            onChange(found);
          }
        }}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {edges.map((value) => (
            <SelectItem key={value} value={value}>
              {EDGE_NAMES[value]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
