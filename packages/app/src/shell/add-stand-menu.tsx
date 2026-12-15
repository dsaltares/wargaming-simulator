import type { Base } from "@wargaming/core/model/base.ts";
import { Fragment, useState } from "react";
import { toast } from "sonner";
import { Button } from "../components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu.tsx";
import { NO_FREE_SPACE_MESSAGE } from "./add-stand.ts";
import { BASE_PRESETS } from "./base-presets.ts";
import { CustomStandDialog } from "./custom-stand-dialog.tsx";

type AddStandMenuProps = {
  /** Adds a stand with the base; false when the table has no room for it. */
  onAdd: (base: Base) => boolean;
};

const GROUPS = [...new Set(BASE_PRESETS.map(({ group }) => group))];

// req: add.menu, add.place, add.custom
/** The "Add stand" menu: the preset bases under a heading per shape, then "Custom…". */
export function AddStandMenu({ onAdd }: AddStandMenuProps) {
  const [customOpen, setCustomOpen] = useState(false);
  const choose = (base: Base) => {
    if (!onAdd(base)) {
      toast(NO_FREE_SPACE_MESSAGE);
    }
  };
  return (
    <>
      <PresetMenu onChoose={choose} onCustom={() => setCustomOpen(true)} />
      <CustomStandDialog open={customOpen} onOpenChange={setCustomOpen} onAdd={choose} />
    </>
  );
}

function PresetMenu({
  onChoose,
  onCustom,
}: {
  onChoose: (base: Base) => void;
  onCustom: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm">
          Add stand
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {GROUPS.map((group) => (
          <Fragment key={group}>
            <DropdownMenuLabel>{group}</DropdownMenuLabel>
            <DropdownMenuGroup>
              {BASE_PRESETS.filter((preset) => preset.group === group).map((preset) => (
                <DropdownMenuItem key={preset.label} onSelect={() => onChoose(preset.base)}>
                  {preset.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </Fragment>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onCustom}>Custom…</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
