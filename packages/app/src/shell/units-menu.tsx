import { DropdownMenuRadioGroup, DropdownMenuRadioItem } from "#/components/ui/dropdown-menu.tsx";
import { UnitsChoice } from "#/logic/units.ts";
import type { UnitsStore } from "#/renderer/units-store.ts";
import { useUnitsChoice } from "#/renderer/units-store-hooks.ts";

const LABELS: Record<UnitsChoice, string> = { in: "Inches", cm: "Centimetres" };

// req: measure.units
/** The "Units" submenu's contents: Inches or Centimetres, with the current choice marked. */
export function UnitsRadioGroup({ units }: { units: UnitsStore }) {
  const current = useUnitsChoice(units);
  const onValueChange = (value: string) => {
    const parsed = UnitsChoice.safeParse(value);
    if (parsed.success) {
      units.setUnits(parsed.data);
    }
  };
  return (
    <DropdownMenuRadioGroup value={current} onValueChange={onValueChange}>
      {UnitsChoice.options.map((option) => (
        <DropdownMenuRadioItem key={option} value={option}>
          {LABELS[option]}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}
