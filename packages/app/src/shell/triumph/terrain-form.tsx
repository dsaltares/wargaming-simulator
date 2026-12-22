import type { AreaSize } from "@wargaming/core/model/terrain.ts";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { Button } from "#/components/ui/button.tsx";
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { changed, type TerrainFormErrors } from "#/logic/terrain-form.ts";
import type { TriumphAreaShape, TriumphAreaSize } from "#/logic/triumph/terrain.ts";
import {
  chooseSizeOrShape,
  editedTriumphArea,
  ORDINARY_OUTLINES,
  readTriumphAreaForm,
  SHAPE_NAMES,
  SIZE_NAMES,
  type TriumphAreaFields,
} from "#/logic/triumph/terrain-form.ts";
import { OutlineField, SizeField } from "#/shell/terrain-form-fields.tsx";

type FieldsetProps = {
  fields: TriumphAreaFields;
  errors: TerrainFormErrors;
  onChange: (fields: TriumphAreaFields) => void;
};

function ChoiceField<T extends string>({
  label,
  value,
  names,
  onChange,
}: {
  label: string;
  value: T;
  names: Record<T, string>;
  onChange: (value: T) => void;
}) {
  const id = useId();
  const values = Object.keys(names) as T[];
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value}
        onValueChange={(chosen) => {
          const found = values.find((option) => option === chosen);
          if (found !== undefined) {
            onChange(found);
          }
        }}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {values.map((option) => (
            <SelectItem key={option} value={option}>
              {names[option]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// req: pack.terrain-fields
/** Size, Shape, an Ordinary area's Outline, Width, Depth and a hill's Height, in MU. */
export function TriumphAreaFieldset({ fields, errors, onChange }: FieldsetProps) {
  const sizeProps = {
    fields,
    errors,
    units: "mu" as const,
    onChange: (changes: Partial<TriumphAreaFields>) => onChange({ ...fields, ...changes }),
  };
  return (
    <>
      <ChoiceField<TriumphAreaSize>
        label="Size"
        value={fields.size}
        names={SIZE_NAMES}
        onChange={(size) => onChange(chooseSizeOrShape(fields, { size }))}
      />
      <ChoiceField<TriumphAreaShape>
        label="Shape"
        value={fields.shape}
        names={SHAPE_NAMES}
        onChange={(shape) => onChange(chooseSizeOrShape(fields, { shape }))}
      />
      {fields.shape === "edge" ? null : (
        <OutlineField
          outline={fields.outline}
          outlines={ORDINARY_OUTLINES}
          onChange={(outline) => onChange({ ...fields, outline })}
        />
      )}
      <SizeField field="width" label="Width" props={sizeProps} />
      <SizeField field="depth" label="Depth" props={sizeProps} />
      {fields.height === undefined ? null : (
        <SizeField field="height" label="Height" props={sizeProps} />
      )}
    </>
  );
}

// req: pack.terrain-fields
/** The gallery's fields of a Triumph! area, with "Back" and "Add". */
export function TriumphAreaPanel({
  initial,
  onBack,
  onAdd,
}: {
  initial: TriumphAreaFields;
  onBack: () => void;
  onAdd: (size: AreaSize) => void;
}) {
  const [fields, setFields] = useState(initial);
  const { errors, size } = readTriumphAreaForm(fields);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (size !== null && size.type === "area") {
      onAdd(size);
    }
  };
  return (
    <TriumphAreaForm title="Add terrain" description="Choose its size and shape." onSubmit={submit}>
      <TriumphAreaFieldset fields={fields} errors={errors} onChange={setFields} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" disabled={size === null}>
          Add
        </Button>
      </DialogFooter>
    </TriumphAreaForm>
  );
}

// req: pack.terrain-edit
/** "Edit terrain"'s fields of a Triumph! area, filled from the piece; null when nothing changed. */
export function TriumphAreaEditForm({
  before,
  shown,
  onSave,
}: {
  before: AreaSize;
  shown: TriumphAreaFields;
  onSave: (size: AreaSize | null) => void;
}) {
  const [fields, setFields] = useState(shown);
  const { errors, size } = readTriumphAreaForm(fields);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (size !== null && size.type === "area") {
      const after = editedTriumphArea(before, shown, fields, size);
      onSave(changed(before, after) ? after : null);
    }
  };
  return (
    <TriumphAreaForm
      title="Edit terrain"
      description="Change its size and shape."
      onSubmit={submit}
    >
      <TriumphAreaFieldset fields={fields} errors={errors} onChange={setFields} />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={size === null}>
          Save
        </Button>
      </DialogFooter>
    </TriumphAreaForm>
  );
}

function TriumphAreaForm({
  title,
  description,
  onSubmit,
  children,
}: {
  title: string;
  description: string;
  onSubmit: (event: FormEvent) => void;
  children: ReactNode;
}) {
  return (
    <form className="grid gap-4" onSubmit={onSubmit}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {children}
    </form>
  );
}
