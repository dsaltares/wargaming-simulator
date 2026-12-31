import { type ComponentProps, useId } from "react";
import { Input } from "#/components/ui/input.tsx";
import { Label } from "#/components/ui/label.tsx";

export type FormFieldProps = Omit<ComponentProps<"input">, "id"> & {
  label: string;
  name: string;
  error: string | undefined;
};

/** A labelled input of a page's form, with its message below, announced when it appears. */
export function FormField({ label, error, ...inputProps }: FormFieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  return (
    <div className="grid gap-2 text-left">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error !== undefined}
        aria-describedby={error === undefined ? undefined : messageId}
        {...inputProps}
      />
      <p id={messageId} aria-live="polite" className="min-h-5 text-destructive text-sm">
        {error}
      </p>
    </div>
  );
}

/** The form's own message, for what isn't about one field. */
export function FormMessage({ message }: { message: string | null }) {
  return (
    <p role="alert" className="min-h-5 text-destructive text-sm">
      {message}
    </p>
  );
}

// req: account.sign-up
/** The two fields of a form that sets a password, named as `NewPasswordShape` names them. */
export function NewPasswordFields({
  label,
  errors,
}: {
  label: string;
  errors: { password?: string | undefined; repeatPassword?: string | undefined };
}) {
  return (
    <>
      <FormField
        label={label}
        name="password"
        type="password"
        autoComplete="new-password"
        error={errors.password}
      />
      <FormField
        label="Repeat password"
        name="repeatPassword"
        type="password"
        autoComplete="new-password"
        error={errors.repeatPassword}
      />
    </>
  );
}
