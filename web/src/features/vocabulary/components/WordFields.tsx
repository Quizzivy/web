import { useId, type ReactNode, type Ref } from "react";
import { useTranslation } from "react-i18next";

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
