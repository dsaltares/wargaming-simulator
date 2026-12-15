import type { Base } from "@wargaming/core/model/base.ts";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog.tsx";
import { Input } from "../components/ui/input.tsx";
import { Label } from "../components/ui/label.tsx";
import { RadioGroup, RadioGroupItem } from "../components/ui/radio-group.tsx";
import {
  type CustomShape,
  type CustomSizes,
  customBase,
  isValidSize,
  SIZE_ERROR_MESSAGE,
  sizeFields,
} from "../logic/custom-stand.ts";

type CustomStandDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the chosen base once "Add" closes the dialog. */
  onAdd: (base: Base) => void;
};

const SHAPES: readonly { shape: CustomShape; label: string }[] = [
  { shape: "rect", label: "Rectangle" },
  { shape: "round", label: "Round" },
  { shape: "oval", label: "Oval" },
];

const FIELD_LABELS: Record<keyof CustomSizes, string> = {
  width: "Width",
  depth: "Depth",
  diameter: "Diameter",
};

const STARTING_SIZES: CustomSizes = { width: "25", depth: "25", diameter: "25" };

// req: add.custom
/** The "Custom stand" dialog: a shape and its sizes in whole mm. */
export function CustomStandDialog({ open, onOpenChange, onAdd }: CustomStandDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <CustomStandForm
          onAdd={(base) => {
            onOpenChange(false);
            onAdd(base);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function CustomStandForm({ onAdd }: { onAdd: (base: Base) => void }) {
  const [shape, setShape] = useState<CustomShape>("rect");
  const [sizes, setSizes] = useState<CustomSizes>(STARTING_SIZES);
  const base = customBase(shape, sizes);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (base !== null) {
      onAdd(base);
    }
  };
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Custom stand</DialogTitle>
        <DialogDescription>Choose a base shape and its size in mm.</DialogDescription>
      </DialogHeader>
      <ShapeChoice shape={shape} onChange={setShape} />
      {sizeFields(shape).map((field) => (
        <SizeField
          key={field}
          label={FIELD_LABELS[field]}
          value={sizes[field]}
          onChange={(value) => setSizes({ ...sizes, [field]: value })}
        />
      ))}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={base === null}>
          Add
        </Button>
      </DialogFooter>
    </form>
  );
}

function ShapeChoice({
  shape,
  onChange,
}: {
  shape: CustomShape;
  onChange: (shape: CustomShape) => void;
}) {
  const id = useId();
  return (
    <RadioGroup
      aria-label="Shape"
      className="flex gap-4"
      value={shape}
      onValueChange={(value) => {
        const chosen = SHAPES.find((option) => option.shape === value);
        if (chosen !== undefined) {
          onChange(chosen.shape);
        }
      }}
    >
      {SHAPES.map((option) => (
        <Label key={option.shape} htmlFor={`${id}-${option.shape}`} className="font-normal">
          <RadioGroupItem id={`${id}-${option.shape}`} value={option.shape} />
          {option.label}
        </Label>
      ))}
    </RadioGroup>
  );
}

function SizeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const valid = isValidSize(value);
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        value={value}
        aria-invalid={!valid}
        aria-describedby={valid ? undefined : `${id}-error`}
        onChange={(event) => onChange(event.target.value)}
      />
      {valid ? null : (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {SIZE_ERROR_MESSAGE}
        </p>
      )}
    </div>
  );
}
