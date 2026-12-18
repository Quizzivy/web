import { useId, type ReactNode, type Ref, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { CircleAlert } from "lucide-react";
import {
  DialogShellBody,
  DialogShellFooter,
} from "@/components/shared/form/DialogShell";
import { Button } from "@/components/ui/button";

/** PHONE_SHEET makes a dialog a sheet at the bottom edge of a phone's screen. */
export const PHONE_SHEET =
  "max-[767px]:top-auto max-[767px]:bottom-0 max-[767px]:w-full max-[767px]:translate-y-0 max-[767px]:rounded-b-none max-[767px]:rounded-t-2xl";

/** FOOT_BUTTON is a dialog's foot button, as the form dialogs draw it and 40px high on a phone. */
export const FOOT_BUTTON =
  "text-ui h-9 px-3.5 leading-normal shadow-none max-[767px]:h-10";

/** LabelledProps names one field of a dialog: its label, whether it may stay empty, its hint and its error. */
export type LabelledProps = Readonly<{
  label: string;
  optional?: boolean;
  hint?: string | undefined;
  error?: string | null | undefined;
  blockRef?: Ref<HTMLDivElement> | undefined;
  children: (
    field: Readonly<{ id: string; describedBy: string | undefined; invalid: boolean }>,
  ) => ReactNode;
}>;

/** Labelled draws a field as the form dialogs do: the label above, the hint and the error below, both tied to the control. */
export function Labelled({
  label,
  optional = false,
  hint,
  error,
  blockRef,
  children,
}: LabelledProps) {
  const { t } = useTranslation();
  const id = useId();
  const failed = error !== null && error !== undefined;
  const describedBy =
    [hint === undefined ? null : `${id}-hint`, failed ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div ref={blockRef} className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-meta font-medium">
        {label}
        {optional ? (
          <span className="text-muted-fg font-normal"> {t("formDialog.optional")}</span>
        ) : null}
      </label>
      {children({ id, describedBy, invalid: failed })}
      {hint === undefined ? null : (
        <p id={`${id}-hint`} className="text-muted-fg text-xs leading-[1.45]">
          {hint}
        </p>
      )}
      {failed ? (
        <p id={`${id}-error`} role="alert" className="text-danger-ink text-xs">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Refusal is the red note over a dialog's foot: why the whole of it was refused. */
export function Refusal({ children }: Readonly<{ children: string }>) {
  return (
    <div
      role="alert"
      className="bg-danger-soft flex items-start gap-2.5 rounded-lg px-3 py-2.5 text-sm leading-normal"
    >
      <CircleAlert
        aria-hidden="true"
        className="text-danger-ink mt-px size-4 flex-none"
      />
      <span className="min-w-0 flex-1 text-pretty">{children}</span>
    </div>
  );
}

/**
 * DialogForm is a dialog's form: its fields, why the whole of it was refused,
 * Cancel and the submit. While `resting` the submit answers `aria-disabled`,
 * and the caller ignores it.
 */
export function DialogForm({
  children,
  submitLabel,
  cancelLabel,
  resting,
  error,
  onSubmit,
  onCancel,
}: Readonly<{
  children: ReactNode;
  submitLabel: string;
  cancelLabel?: string | undefined;
  resting: boolean;
  error: string | null;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}>) {
  const { t } = useTranslation();
  return (
    <form noValidate onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
      <DialogShellBody>
        {children}
        {error === null ? null : <Refusal>{error}</Refusal>}
      </DialogShellBody>
      <DialogShellFooter>
        <Button
          type="button"
          variant="outline"
          className={FOOT_BUTTON}
          onClick={onCancel}
        >
          {cancelLabel ?? t("common.cancel")}
        </Button>
        <Button
          type="submit"
          className={FOOT_BUTTON}
          aria-disabled={resting || undefined}
        >
          {submitLabel}
        </Button>
      </DialogShellFooter>
    </form>
  );
}
