import type { Resize } from "@wargaming/core/commands/terrain-resize.ts";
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
  type TerrainFormFields,
  type TerrainFormSize,
  terrainFormFields,
} from "#/logic/terrain-form.ts";
import type { Units } from "#/logic/units.ts";
import { AreaFields, PathFields } from "./terrain-form-fields.tsx";

/** An area or a path: the pieces "Edit terrain" resizes. */
export type EditablePiece = TerrainPiece & { size: AreaSize | PathSize };

// req: terrain-edit.dialog
export function isEditable(piece: TerrainPiece | undefined): piece is EditablePiece {
  return piece !== undefined && piece.size.type !== "model";
}

export type EditTerrainDialogProps = {
  /** The one selected area or path in terrain mode; the button is disabled while it is null. */
  piece: EditablePiece | null;
  /** The units the sizes are typed in. */
  units: Units;
  /** Applies the new size once "Save" closes the dialog with a changed value. */
  onResize: (piece: EditablePiece, size: Resize) => void;
};

// req: terrain-edit.dialog
/** The "Edit terrain" toolbar button and its dialog of the selected area's or path's size. */
export function EditTerrainDialog({ piece, units, onResize }: EditTerrainDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" disabled={piece === null} onClick={() => setOpen(true)}>
        Edit terrain
      </Button>
      <Dialog open={open && piece !== null} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          {piece === null ? null : (
            <EditForm
              key={piece.id}
              piece={piece}
              units={units}
              onSave={(size) => {
                setOpen(false);
                if (size !== null) {
                  onResize(piece, size);
                }
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function formSize(piece: EditablePiece): TerrainFormSize {
  return piece.size.type === "path" ? { type: "path", width: piece.size.width } : piece.size;
}

type EditFormProps = {
  piece: EditablePiece;
  units: Units;
  /** Called with the new size, or null when no value changed. */
  onSave: (size: Resize | null) => void;
};

// req: terrain-edit.dialog, terrain-form.validation
function EditForm({ piece, units, onSave }: EditFormProps) {
  const before = formSize(piece);
  const [shown] = useState(() => terrainFormFields(before, units));
  const [fields, setFields] = useState<TerrainFormFields>(shown);
  const { errors, size } = readTerrainForm(fields, units);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (size !== null) {
      const after = editedSize(before, shown, fields, size);
      onSave(changed(before, after) ? after : null);
    }
  };
  const onChange = (changes: Partial<TerrainFormFields>) =>
    setFields({ ...fields, ...changes } as TerrainFormFields);
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Edit terrain</DialogTitle>
        <DialogDescription>
          {fields.type === "area" ? "Change its outline and size." : "Change its width."}
        </DialogDescription>
      </DialogHeader>
      {fields.type === "area" ? (
        <AreaFields props={{ fields, errors, units, onChange }} />
      ) : (
        <PathFields props={{ fields, errors, units, onChange }} />
      )}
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
