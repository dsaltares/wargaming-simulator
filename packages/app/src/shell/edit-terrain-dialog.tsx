import type { Resize } from "@wargaming/core/commands/terrain-resize.ts";
import type { GameId } from "@wargaming/core/model/game-id.ts";
import type { AreaSize, PathSize, TerrainPiece } from "@wargaming/core/model/terrain.ts";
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
import {
  changed,
  editedSize,
  readTerrainForm,
  type TerrainFormErrors,
  type TerrainFormFields,
  type TerrainFormSize,
  terrainFormFields,
  terrainLimits,
} from "#/logic/terrain-form.ts";
import { triumphAreaFields, usesTriumphAreaForm } from "#/logic/triumph/terrain-form.ts";
import type { Units } from "#/logic/units.ts";
import { AreaFields, CoastFields, PathFields } from "./terrain-form-fields.tsx";
import { TriumphAreaEditForm } from "./triumph/terrain-form.tsx";

/** An area or a path: the pieces "Edit terrain" resizes. */
export type EditablePiece = TerrainPiece & { size: AreaSize | PathSize };

// req: terrain-edit.dialog
export function isEditable(piece: TerrainPiece | undefined): piece is EditablePiece {
  return piece !== undefined && piece.size.type !== "model";
}

export type EditTerrainDialogProps = {
  /** The one selected area or path in terrain mode; "Edit terrain" is disabled while it is null. */
  piece: EditablePiece | null;
  /** The units the sizes are typed in. */
  units: Units;
  /** The game, whose limits the sizes are checked against. */
  gameId: GameId;
  /** Applies the new size once "Save" closes the dialog with a changed value. */
  onResize: (piece: EditablePiece, size: Resize) => void;
};

// req: terrain-edit.dialog
/** The "Edit terrain" dialog of the selected area's or path's size. */
export function EditTerrainDialog({
  open,
  onOpenChange,
  piece,
  units,
  gameId,
  onResize,
}: EditTerrainDialogProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open && piece !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        {piece === null ? null : (
          <PieceForm
            key={piece.id}
            piece={piece}
            units={units}
            gameId={gameId}
            onSave={(size) => {
              onOpenChange(false);
              if (size !== null) {
                onResize(piece, size);
              }
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

// req: terrain-edit.dialog, pack.terrain-edit
/** Triumph!'s fields for the areas it offers, else today's. */
function PieceForm(props: EditFormProps) {
  const { piece, gameId, onSave } = props;
  if (piece.size.type === "area" && usesTriumphAreaForm(gameId, piece.kind)) {
    const before = piece.size;
    return (
      <TriumphAreaEditForm
        before={before}
        shown={triumphAreaFields(piece.kind, before)}
        onSave={onSave}
      />
    );
  }
  return <EditForm {...props} />;
}

function formSize({ size }: EditablePiece): TerrainFormSize {
  if (size.type === "path") {
    return { type: "path", width: size.width };
  }
  return size.outline === "shore" ? { type: "coast", depth: size.depth } : size;
}

// req: terrain-edit.dialog
/** The whole new size; a coast keeps its outline and width, and core keeps its flat side in place. */
function toResize({ size }: EditablePiece, edited: TerrainFormSize): Resize {
  if (edited.type !== "coast") {
    return edited;
  }
  return size.type === "area"
    ? { ...size, depth: edited.depth }
    : { type: "path", width: size.width };
}

const DESCRIPTIONS: Record<TerrainFormFields["type"], string> = {
  area: "Change its outline and size.",
  path: "Change its width.",
  coast: "Change its depth.",
};

type EditFormProps = {
  piece: EditablePiece;
  units: Units;
  gameId: GameId;
  /** Called with the new size, or null when no value changed. */
  onSave: (size: Resize | null) => void;
};

// req: terrain-edit.dialog, terrain-form.validation, pack.terrain-ranges
function EditForm({ piece, units, gameId, onSave }: EditFormProps) {
  const before = formSize(piece);
  const [shown] = useState(() => terrainFormFields(before, units));
  const [fields, setFields] = useState<TerrainFormFields>(shown);
  const { errors, size } = readTerrainForm(fields, units, terrainLimits(gameId, piece.kind, units));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (size !== null) {
      const after = editedSize(before, shown, fields, size);
      onSave(changed(before, after) ? toResize(piece, after) : null);
    }
  };
  const onChange = (changes: Partial<TerrainFormFields>) =>
    setFields({ ...fields, ...changes } as TerrainFormFields);
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Edit terrain</DialogTitle>
        <DialogDescription>{DESCRIPTIONS[fields.type]}</DialogDescription>
      </DialogHeader>
      <EditFields props={{ fields, errors, units, onChange }} />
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
    </form>
  );
}

type EditFieldsProps = {
  fields: TerrainFormFields;
  errors: TerrainFormErrors;
  units: Units;
  onChange: (changes: Partial<TerrainFormFields>) => void;
};

// req: terrain-edit.dialog
function EditFields({ props: { fields, ...rest } }: { props: EditFieldsProps }) {
  switch (fields.type) {
    case "area":
      return <AreaFields props={{ fields, ...rest }} />;
    case "path":
      return <PathFields props={{ fields, ...rest }} />;
    case "coast":
      return <CoastFields props={{ fields, ...rest }} />;
  }
}
