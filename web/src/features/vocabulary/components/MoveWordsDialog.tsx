import { useState, type RefObject, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { FolderInput } from "lucide-react";
import { DialogShell, DialogShellHeader } from "@/components/shared/form/DialogShell";
import { SelectField } from "@/components/shared/form/fields/SelectField";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { moveTargetsQuery } from "../api";
import { DialogForm, PHONE_SHEET } from "@/components/shared/form/DialogForm";
import { Labelled } from "@/components/shared/form/Labelled";

/** MoveTarget is the list words move to. */
export type MoveTarget = Readonly<{ id: string; name: string }>;

type Props = Readonly<{
  from: string;
  count: number;
  pending: boolean;
  error: string | null;
  onMove: (target: MoveTarget) => void;
}>;

/**
 * MoveWordsDialog picks which of the teacher's other lists the selected words
 * go to. Students keep what they know of them.
 */
export function MoveWordsDialog({
  open,
  onOpenChange,
  returnFocus,
  ...props
}: Props &
  Readonly<{
    open: boolean;
    onOpenChange: (open: boolean) => void;
    returnFocus?: RefObject<HTMLElement | null> | undefined;
  }>) {
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      width={440}
      className={PHONE_SHEET}
      returnFocus={returnFocus}
    >
      {open ? <Targets {...props} onCancel={() => onOpenChange(false)} /> : null}
    </DialogShell>
  );
}

function Targets({
  from,
  count,
  pending,
  error,
  onMove,
  onCancel,
}: Props & Readonly<{ onCancel: () => void }>) {
  const { t } = useTranslation();
  const [target, setTarget] = useState("");
  const [missing, setMissing] = useState(false);
  const lists = useQuery(moveTargetsQuery());
  const others = (lists.data?.items ?? []).filter((list) => list.id !== from);
  const chosen = others.find((list) => list.id === target);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    if (chosen === undefined) setMissing(true);
    else onMove({ id: chosen.id, name: chosen.name });
  };
  return (
    <>
      <DialogShellHeader
        icon={FolderInput}
        title={t("vocabulary.bulk.moveTitle", { count })}
        description={t("vocabulary.bulk.moveBody")}
      />
      <DialogForm
        submitLabel={t("vocabulary.bulk.moveSubmit")}
        resting={pending || others.length === 0}
        error={error}
        onSubmit={submit}
        onCancel={onCancel}
      >
        {lists.isPending ? (
          <div role="status" aria-label={t("common.loading")}>
            <Skeleton className="h-9 w-full" />
          </div>
        ) : null}
        {lists.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p role="alert">{t("vocabulary.listsFailed")}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void lists.refetch()}
            >
              {t("common.retry")}
            </Button>
          </div>
        ) : null}
        {lists.isSuccess && others.length === 0 ? (
          <p className="text-muted-fg text-sm">{t("vocabulary.bulk.noTarget")}</p>
        ) : null}
        {others.length > 0 ? (
          <Labelled
            label={t("vocabulary.bulk.target")}
            error={missing ? t("vocabulary.bulk.targetRequired") : null}
          >
            {(field) => (
              <SelectField
                {...field}
                label={t("vocabulary.bulk.target")}
                value={target}
                placeholder={t("vocabulary.bulk.targetPlaceholder")}
                locked={pending}
                options={others.map((list) => ({ value: list.id, label: list.name }))}
                onChange={(next) => {
                  setTarget(next);
                  setMissing(false);
                }}
              />
            )}
          </Labelled>
        ) : null}
      </DialogForm>
    </>
  );
}
