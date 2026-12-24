import { type FormEvent, useId, useState } from "react";
import { Button } from "#/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "#/components/ui/dialog.tsx";
import { Label } from "#/components/ui/label.tsx";
import { Textarea } from "#/components/ui/textarea.tsx";
import type { BuilderList } from "#/logic/triumph/builder-list.ts";
import {
  IMPORT_LIST_HELP,
  type ImportListView,
  importListView,
} from "#/logic/triumph/import-list.ts";

export type ImportListButtonProps = {
  /** The player the list is for, as the dialog names them. */
  playerName: string;
  /** What importing replaces of the player's army; null when they have none. */
  replaces: string | null;
  /** Receives the list on "Import"; the dialog applies nothing. */
  onImport: (list: BuilderList) => void;
  disabled?: boolean;
};

// req: army.import-dialog
/** "Import list…", opening the "Import list" dialog over the one it is in. */
export function ImportListButton({
  playerName,
  replaces,
  onImport,
  disabled,
}: ImportListButtonProps) {
  const [open, setOpen] = useState(false);
  const imported = (list: BuilderList) => {
    onImport(list);
    setOpen(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="shrink-0" disabled={disabled}>
          Import list…
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <ImportListForm playerName={playerName} replaces={replaces} onImport={imported} />
      </DialogContent>
    </Dialog>
  );
}

type ImportListFormProps = Omit<ImportListButtonProps, "disabled">;

// req: army.import-dialog, army.import-errors, army.import-replaces
function ImportListForm({ playerName, replaces, onImport }: ImportListFormProps) {
  const id = useId();
  const [text, setText] = useState("");
  const view = importListView(text);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // React events bubble through portals: without this the "Players" form would submit too.
    event.stopPropagation();
    if (view.kind === "list") {
      onImport(view.list);
    }
  };
  return (
    <form className="grid min-w-0 gap-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Import list</DialogTitle>
        <DialogDescription className="grid gap-1">
          <span>For {playerName}.</span>
          <span>{IMPORT_LIST_HELP}</span>
          {replaces === null ? null : <span className="text-foreground">{replaces}</span>}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-2">
        <Label htmlFor={id}>Army list</Label>
        <Textarea
          id={id}
          value={text}
          aria-invalid={view.kind === "error"}
          aria-describedby={`${id}-status`}
          spellCheck={false}
          className="h-48 resize-none overflow-y-auto font-mono text-xs md:text-xs"
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      <div id={`${id}-status`} role="status" className="grid min-h-5 gap-1 text-sm">
        <ViewText view={view} />
      </div>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={view.kind !== "list"}>
          Import
        </Button>
      </DialogFooter>
    </form>
  );
}

function ViewText({ view }: { view: ImportListView }) {
  switch (view.kind) {
    case "empty":
      return null;
    case "error":
      return <p className="text-destructive">{view.message}</p>;
    case "list":
      return (
        <>
          <p className="font-medium">{view.summary}</p>
          <p>{view.factionLabel}</p>
          {view.unmatched.map((line) => (
            <p key={line} className="text-muted-foreground">
              {line}
            </p>
          ))}
        </>
      );
  }
}
