import {
  categoryOf,
  TERRAIN_KINDS,
  type TerrainKind,
} from "@wargaming/core/model/terrain-kinds.ts";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs.tsx";
import {
  CATEGORIES_INFO,
  TERRAIN_CATALOG,
  THEME_KINDS,
  THEME_NAMES,
  THEME_ORDER,
} from "#/logic/terrain-catalog.ts";
import { type AreaFormFields, readTerrainForm, terrainFormDefaults } from "#/logic/terrain-form.ts";
import type { Units } from "#/logic/units.ts";
import type { NewTerrain } from "./add-terrain.ts";
import { AreaFields } from "./terrain-form-fields.tsx";

type TerrainGalleryDialogProps = {
  /** Turns terrain mode on as the dialog opens. */
  onOpen: () => void;
  /** The units an area's sizes are typed in. */
  units: Units;
  /** Called with the chosen piece once the dialog closes. */
  onAdd: (piece: NewTerrain) => void;
};

// req: gallery.open
/** The "Add terrain" toolbar button and its gallery of terrain kinds, one tab per theme. */
export function TerrainGalleryDialog({ onOpen, units, onAdd }: TerrainGalleryDialogProps) {
  const [open, setOpen] = useState(false);
  const add = (piece: NewTerrain) => {
    setOpen(false);
    onAdd(piece);
  };
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          onOpen();
          setOpen(true);
        }}
      >
        Add terrain
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <Gallery units={units} onAdd={add} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function Gallery({ units, onAdd }: { units: Units; onAdd: (piece: NewTerrain) => void }) {
  const [area, setArea] = useState<{ kind: TerrainKind; fields: AreaFormFields } | null>(null);
  // req: gallery.place, gallery.area
  const choose = (kind: TerrainKind) => {
    const fields = terrainFormDefaults(kind, units);
    if (fields === null) {
      onAdd({ kind, size: { type: "model" } });
    } else if (fields.type === "area") {
      setArea({ kind, fields });
    }
  };
  if (area !== null) {
    return (
      <AreaPanel
        initial={area.fields}
        units={units}
        onBack={() => setArea(null)}
        onAdd={(size) => onAdd({ kind: area.kind, size })}
      />
    );
  }
  return <Tiles onChoose={choose} />;
}

// req: gallery.open
function Tiles({ onChoose }: { onChoose: (kind: TerrainKind) => void }) {
  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Add terrain</DialogTitle>
        <DialogDescription>It goes at the centre of the view.</DialogDescription>
      </DialogHeader>
      <Tabs defaultValue={THEME_ORDER[0]}>
        <TabsList>
          {THEME_ORDER.map((theme) => (
            <TabsTrigger key={theme} value={theme}>
              {THEME_NAMES[theme]}
            </TabsTrigger>
          ))}
        </TabsList>
        {THEME_ORDER.map((theme) => (
          <TabsContent key={theme} value={theme} className="grid grid-cols-4 gap-2">
            {THEME_KINDS[theme].map((kind) => (
              <Tile key={kind} kind={kind} onChoose={onChoose} />
            ))}
          </TabsContent>
        ))}
      </Tabs>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
      </DialogFooter>
    </div>
  );
}

// Path tiles start a drawing (`gallery.path`), which isn't built yet: they are disabled until then.
function Tile({ kind, onChoose }: { kind: TerrainKind; onChoose: (kind: TerrainKind) => void }) {
  const { name, thumbnail } = TERRAIN_CATALOG[kind];
  return (
    <button
      type="button"
      data-testid={`terrain-tile:${kind}`}
      disabled={TERRAIN_KINDS[kind].type === "path"}
      className="flex flex-col items-center gap-1 rounded-md border p-2 text-sm hover:bg-accent disabled:opacity-50"
      onClick={() => onChoose(kind)}
    >
      <img src={thumbnail} alt="" width={64} height={64} className="size-16" />
      <span className="font-medium">{name}</span>
      <span className="text-muted-foreground text-xs">
        {CATEGORIES_INFO[categoryOf(kind)].name}
      </span>
    </button>
  );
}

// req: gallery.area, terrain-form.validation
function AreaPanel({
  initial,
  units,
  onBack,
  onAdd,
}: {
  initial: AreaFormFields;
  units: Units;
  onBack: () => void;
  onAdd: (size: NewTerrain["size"]) => void;
}) {
  const [fields, setFields] = useState(initial);
  const { errors, size } = readTerrainForm(fields, units);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (size !== null && size.type === "area") {
      onAdd(size);
    }
  };
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Add terrain</DialogTitle>
        <DialogDescription>Choose its outline and size.</DialogDescription>
      </DialogHeader>
      <AreaFields
        props={{
          fields,
          errors,
          units,
          onChange: (changes) => setFields({ ...fields, ...changes }),
        }}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" disabled={size === null}>
          Add
        </Button>
      </DialogFooter>
    </form>
  );
}
