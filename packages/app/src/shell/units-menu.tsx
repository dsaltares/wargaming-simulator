import { Button } from "../components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu.tsx";
import { type Units, UnitsSchema } from "../logic/units.ts";
import type { UnitsStore } from "../renderer/units-store.ts";
import { useUnits } from "../renderer/units-store-hooks.ts";

const LABELS: Record<Units, string> = { in: "Inches", cm: "Centimetres" };

// req: measure.units
/** The "Units" menu: Inches or Centimetres, with the current choice marked. */
export function UnitsMenu({ units }: { units: UnitsStore }) {
  const current = useUnits(units);
  const onValueChange = (value: string) => {
    const parsed = UnitsSchema.safeParse(value);
    if (parsed.success) {
      units.setUnits(parsed.data);
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm">
          Units
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={current} onValueChange={onValueChange}>
          {UnitsSchema.options.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {LABELS[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
