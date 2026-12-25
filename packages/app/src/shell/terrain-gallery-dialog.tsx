import type { GameId } from "@wargaming/core/model/game-id.ts";
import type { TableEdge } from "@wargaming/core/model/terrain-edge.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import type { ReactNode } from "react";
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
import { PACK_TERRAIN } from "#/logic/packs/terrain.ts";
import {
  type GalleryTab,
  galleryTabs,
  kindLabel,
  TERRAIN_CATALOG,
  THEME_NAMES,
} from "#/logic/terrain-catalog.ts";
import {
  type AreaFormFields,
  type CoastFormFields,
  type PathFormFields,
  readTerrainForm,
  type TerrainFormFields,
  type TerrainLimits,
  terrainFormDefaults,
  terrainLimits,
} from "#/logic/terrain-form.ts";
import {
  type TriumphAreaFields,
  triumphAreaDefaults,
  usesTriumphAreaForm,
} from "#/logic/triumph/terrain-form.ts";
import type { Units } from "#/logic/units.ts";
import type { NewTerrain } from "./add-terrain.ts";
import { AreaFields, CoastFields, EdgeField, PathFields } from "./terrain-form-fields.tsx";
import { TriumphAreaPanel } from "./triumph/terrain-form.tsx";

type TerrainGalleryDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The units an area's sizes are typed in. */
  units: Units;
  /** The kinds the game's pack offers. */
  kinds: readonly TerrainKind[];
  /** The game, whose names, sizes and coast edges the gallery shows. */
  gameId: GameId;
  /** Called with the chosen piece once the dialog closes. */
  onAdd: (piece: NewTerrain) => void;
  /** Called with the chosen path kind and its width in mm once the dialog closes. */
  onDraw: (kind: TerrainKind, width: number) => void;
};

type GalleryChoice = {
  gameId: GameId;
  onAdd: (piece: NewTerrain) => void;
  onDraw: (kind: TerrainKind, width: number) => void;
};

// req: gallery.open
/** The "Add terrain" gallery of terrain kinds, one tab per theme. */
export function TerrainGalleryDialog({
  open,
  onOpenChange,
  units,
  kinds,
  gameId,
  onAdd,
  onDraw,
}: TerrainGalleryDialogProps) {
  const add = (piece: NewTerrain) => {
    onOpenChange(false);
    onAdd(piece);
  };
  const draw = (kind: TerrainKind, width: number) => {
    onOpenChange(false);
    onDraw(kind, width);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <Gallery
          units={units}
          tabs={galleryTabs(kinds)}
          choice={{ gameId, onAdd: add, onDraw: draw }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** The units the fields are typed in and the limits they are checked against. */
type PanelContext = { units: Units; limits: TerrainLimits };

type Chosen =
  | { kind: TerrainKind; fields: TerrainFormFields }
  | { kind: TerrainKind; triumphArea: TriumphAreaFields };

function Gallery({
  units,
  tabs,
  choice,
}: {
  units: Units;
  tabs: readonly GalleryTab[];
  choice: GalleryChoice;
}) {
  const [chosen, setChosen] = useState<Chosen | null>(null);
  // req: gallery.place, gallery.area, gallery.path, pack.terrain-fields
  const choose = (tile: TerrainKind) => {
    if (usesTriumphAreaForm(choice.gameId, tile)) {
      setChosen({ kind: tile, triumphArea: triumphAreaDefaults(tile) });
      return;
    }
    const defaults = terrainFormDefaults(tile, units, choice.gameId);
    if (defaults === null) {
      choice.onAdd({ kind: tile, size: { type: "model" } });
    } else {
      setChosen({ kind: tile, fields: defaults });
    }
  };
  if (chosen === null) {
    return <Tiles tabs={tabs} gameId={choice.gameId} onChoose={choose} />;
  }
  return (
    <FieldsPanel chosen={chosen} units={units} choice={choice} onBack={() => setChosen(null)} />
  );
}

function FieldsPanel({
  chosen,
  units,
  choice,
  onBack,
}: {
  chosen: Chosen;
  units: Units;
  choice: GalleryChoice;
  onBack: () => void;
}) {
  const { kind } = chosen;
  const onAdd = (size: NewTerrain["size"]) => choice.onAdd({ kind, size });
  if ("triumphArea" in chosen) {
    return <TriumphAreaPanel initial={chosen.triumphArea} onBack={onBack} onAdd={onAdd} />;
  }
  const { fields } = chosen;
  const form = { units, limits: terrainLimits(choice.gameId, kind, units) };
  switch (fields.type) {
    case "area":
      return <AreaPanel initial={fields} units={units} onBack={onBack} onAdd={onAdd} />;
    case "coast":
      return (
        <CoastPanel
          initial={fields}
          edges={PACK_TERRAIN[choice.gameId].coastEdges}
          form={form}
          onBack={onBack}
          onAdd={onAdd}
        />
      );
    case "path":
      return (
        <PathPanel
          initial={fields}
          form={form}
          onBack={onBack}
          onDraw={(width) => choice.onDraw(kind, width)}
        />
      );
  }
}

// req: gallery.open, pack.terrain
function Tiles({
  tabs,
  gameId,
  onChoose,
}: {
  tabs: readonly GalleryTab[];
  gameId: GameId;
  onChoose: (kind: TerrainKind) => void;
}) {
  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Add terrain</DialogTitle>
        <DialogDescription>It goes at the centre of the view.</DialogDescription>
      </DialogHeader>
      <Tabs defaultValue={tabs[0]?.theme}>
        <TabsList>
          {tabs.map(({ theme }) => (
            <TabsTrigger key={theme} value={theme}>
              {THEME_NAMES[theme]}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map(({ theme, kinds }) => (
          <TabsContent
            key={theme}
            value={theme}
            className="grid max-h-[60vh] grid-cols-4 gap-2 overflow-y-auto pr-1"
          >
            {kinds.map((kind) => (
              <Tile key={kind} kind={kind} gameId={gameId} onChoose={onChoose} />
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

// req: pack.terrain
function Tile({
  kind,
  gameId,
  onChoose,
}: {
  kind: TerrainKind;
  gameId: GameId;
  onChoose: (kind: TerrainKind) => void;
}) {
  const { thumbnail } = TERRAIN_CATALOG[kind];
  const { name, type } = kindLabel(gameId, kind);
  return (
    <button
      type="button"
      data-testid={`terrain-tile:${kind}`}
      className="flex flex-col items-center gap-1 rounded-md border p-2 text-sm hover:bg-accent disabled:opacity-50"
      onClick={() => onChoose(kind)}
    >
      <img src={thumbnail} alt="" width={64} height={64} className="size-16" />
      <span className="font-medium">{name}</span>
      <span className="text-muted-foreground text-xs">{type}</span>
    </button>
  );
}

type PanelFormProps = {
  description: string;
  /** The submit button's text. */
  confirm: string;
  canConfirm: boolean;
  onSubmit: () => void;
  onBack: () => void;
  children: ReactNode;
};

// req: gallery.area, gallery.coast, gallery.path
/** The gallery's second step: a kind's fields between the title and "Back". */
function PanelForm(props: PanelFormProps) {
  const { description, confirm, canConfirm, onSubmit, onBack, children } = props;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Add terrain</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {children}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" disabled={!canConfirm}>
          {confirm}
        </Button>
      </DialogFooter>
    </form>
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
  const submit = () => {
    if (size !== null && size.type === "area") {
      onAdd(size);
    }
  };
  return (
    <PanelForm
      description="Choose its outline and size."
      confirm="Add"
      canConfirm={size !== null}
      onSubmit={submit}
      onBack={onBack}
    >
      <AreaFields
        props={{
          fields,
          errors,
          units,
          onChange: (changes) => setFields({ ...fields, ...changes }),
        }}
      />
    </PanelForm>
  );
}

// req: gallery.coast, pack.terrain-ranges
function CoastPanel({
  initial,
  edges,
  form: { units, limits },
  onBack,
  onAdd,
}: {
  initial: CoastFormFields;
  edges: readonly TableEdge[];
  form: PanelContext;
  onBack: () => void;
  onAdd: (size: NewTerrain["size"]) => void;
}) {
  const [fields, setFields] = useState(initial);
  const [edge, setEdge] = useState(edges[0] ?? "left");
  const { errors, size } = readTerrainForm(fields, units, limits);
  const submit = () => {
    if (size !== null && size.type === "coast") {
      onAdd({ type: "coast", edge, depth: size.depth });
    }
  };
  return (
    <PanelForm
      description="Choose the table edge it runs along and its depth."
      confirm="Add"
      canConfirm={size !== null}
      onSubmit={submit}
      onBack={onBack}
    >
      <EdgeField edge={edge} edges={edges} onChange={setEdge} />
      <CoastFields
        props={{
          fields,
          errors,
          units,
          onChange: (changes) => setFields({ ...fields, ...changes }),
        }}
      />
    </PanelForm>
  );
}

// req: gallery.path, terrain-form.validation
function PathPanel({
  initial,
  form: { units, limits },
  onBack,
  onDraw,
}: {
  initial: PathFormFields;
  form: PanelContext;
  onBack: () => void;
  onDraw: (width: number) => void;
}) {
  const [fields, setFields] = useState(initial);
  const { errors, size } = readTerrainForm(fields, units, limits);
  const submit = () => {
    if (size !== null && size.type === "path") {
      onDraw(size.width);
    }
  };
  return (
    <PanelForm
      description="Choose its width, then click on the table to draw it."
      confirm="Draw"
      canConfirm={size !== null}
      onSubmit={submit}
      onBack={onBack}
    >
      <PathFields
        props={{
          fields,
          errors,
          units,
          onChange: (changes) => setFields({ ...fields, ...changes }),
        }}
      />
    </PanelForm>
  );
}
