import { useId } from "react";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";

export type TextFieldProps = {
  label: string;
  value: string;
  error: string | undefined;
  /** The unit the value is in, shown after the input. */
  suffix?: string;
  disabled?: boolean;
  onChange: (text: string) => void;
};

/** A labelled text input with its unit after it and its error message below. */
export function TextField(props: TextFieldProps) {
  const { label, value, error, suffix, disabled = false, onChange } = props;
  const id = useId();
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="text"
          value={value}
          disabled={disabled}
          aria-invalid={error !== undefined}
          aria-describedby={error === undefined ? undefined : `${id}-error`}
          onChange={(event) => onChange(event.target.value)}
        />
        {suffix === undefined ? null : (
          <span className="text-muted-foreground text-sm">{suffix}</span>
        )}
      </div>
      {error === undefined ? null : (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
