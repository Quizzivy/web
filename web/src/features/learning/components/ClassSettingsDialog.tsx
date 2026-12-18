import { useState, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { Callout } from "@/components/shared/Callout";
import { DialogForm, PHONE_SHEET } from "@/components/shared/form/DialogForm";
import { DialogShell, DialogShellHeader } from "@/components/shared/form/DialogShell";
import { ApiError } from "@/lib/api/errors";

type SettingsForm<S> = Readonly<{
  initial: S;
  fields: (settings: S, change: (settings: S) => void) => ReactNode;
  note?: string | undefined;
  onSave: (settings: S) => Promise<unknown>;
  onSaved: () => void;
}>;

/**
 * ClassSettingsDialog changes how one class works with a list or a course,
 * with the fields the assignment had and no class to choose. It says that it
 * is for this class only; `note` adds what a change leaves alone.
 */
export function ClassSettingsDialog<S>({
  open,
  onOpenChange,
  className,
  returnFocus,
  ...form
}: SettingsForm<S> &
  Readonly<{
    open: boolean;
    onOpenChange: (open: boolean) => void;
    className: string;
    returnFocus?: RefObject<HTMLElement | null> | undefined;
  }>) {
  const { t } = useTranslation();
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      width={540}
      className={PHONE_SHEET}
      returnFocus={returnFocus}
    >
      <DialogShellHeader
        title={t("learning.settings.title", { name: className })}
        description={t("learning.settings.onlyThis")}
      />
      <SettingsFields {...form} onCancel={() => onOpenChange(false)} />
    </DialogShell>
  );
}

function SettingsFields<S>({
  initial,
  fields,
  note,
  onSave,
  onSaved,
  onCancel,
}: SettingsForm<S> & Readonly<{ onCancel: () => void }>) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState(initial);
  const save = useMutation({ mutationFn: () => onSave(settings), onSuccess: onSaved });
  const refusal =
    save.error instanceof ApiError ? save.error.message : t("common.actionFailed");
  return (
    <DialogForm
      submitLabel={t("common.saveChanges")}
      resting={save.isPending}
      error={save.isError ? refusal : null}
      onCancel={onCancel}
      onSubmit={(event) => {
        event.preventDefault();
        if (!save.isPending) save.mutate();
      }}
    >
      {fields(settings, setSettings)}
      {note === undefined ? null : <Callout>{note}</Callout>}
    </DialogForm>
  );
}
