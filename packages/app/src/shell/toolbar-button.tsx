import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "#/components/ui/button.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/ui/tooltip.tsx";
import { cn } from "#/lib/utils.ts";

export type ToolbarButtonProps = Omit<ComponentProps<"button">, "children"> & {
  /** The button's accessible name and the start of its tooltip. */
  label: string;
  icon: LucideIcon;
  /** The shortcut the tooltip shows in brackets after the label. */
  shortcut?: string;
};

/** A tooltip's text: the label, then its shortcut in brackets. */
export function tooltipText(label: string, shortcut?: string): string {
  return shortcut === undefined ? label : `${label} (${shortcut})`;
}

// req: shell.toolbar-icons
/** A 32 px icon button whose tooltip, shown on hover or focus even while disabled, gives its label and shortcut. */
export function ToolbarButton({
  label,
  icon: Icon,
  shortcut,
  className,
  ...props
}: ToolbarButtonProps) {
  const button = (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      className={cn("aria-pressed:bg-accent", className)}
      {...props}
    >
      <Icon aria-hidden />
    </Button>
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* Radix shows no tooltip on a disabled button, which gets no pointer events. */}
        {props.disabled ? (
          <span tabIndex={-1} className="inline-flex">
            {button}
          </span>
        ) : (
          button
        )}
      </TooltipTrigger>
      <TooltipContent>{tooltipText(label, shortcut)}</TooltipContent>
    </Tooltip>
  );
}
