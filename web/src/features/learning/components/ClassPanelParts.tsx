import { useRef, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, CloudOff, RotateCw, UserMinus, Users } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/ListState";
import { Button } from "@/components/ui/button";
import {
  ClassSwitcher,
  type ShownClass,
} from "@/features/classes/components/ClassSwitcher";
import { notify } from "@/lib/toast";
import { refusalOf } from "../refusals";
import type { ClassAct } from "./ClassesTable";

const PANEL_BUTTON = "shadow-card h-9 max-[767px]:h-10";

/** ClassesFailed is the tab "Classes and progress", or one class of it, when its figures do not load. */
export function ClassesFailed({ onRetry }: Readonly<{ onRetry: () => void }>) {
  const { t } = useTranslation();
  return (
    <div role="alert">
      <EmptyState
        icon={CloudOff}
        hint={t("learning.classes.failedHint")}
        action={
          <Button variant="outline" className={PANEL_BUTTON} onClick={onRetry}>
            <RotateCw aria-hidden="true" />
            {t("common.retry")}
          </Button>
        }
      >
        {t("learning.classes.failed")}
      </EmptyState>
    </div>
  );
}

/** NoClasses is the tab when no class has the content: what assigning brings, and the button with `onAssign`, which rests with `resting`. */
export function NoClasses({
  hint,
  resting = false,
  onAssign,
}: Readonly<{
  hint: string;
  resting?: boolean;
  onAssign?: (() => void) | undefined;
}>) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={Users}
      hint={hint}
      action={
        onAssign === undefined ? undefined : (
          <Button
            variant="outline"
            className={PANEL_BUTTON}
            disabled={resting}
            onClick={onAssign}
          >
            <Users aria-hidden="true" />
            {t("learning.assign.open")}
          </Button>
        )
      }
    >
      {t("learning.classes.none")}
    </EmptyState>
  );
}

type SharedClass = Readonly<{
  class: Readonly<{ id: string; name: string }>;
  archived: boolean;
}>;

/** ClassBar stands over one class's students: the way back to all the classes when there are several, and the switcher between the active ones. */
export function ClassBar({
  one,
  classes,
  onPick,
}: Readonly<{
  one: SharedClass;
  classes: readonly SharedClass[];
  onPick: (id: string) => void;
}>) {
  const { t } = useTranslation();
  const live = classes.filter((other) => !other.archived).map((other) => other.class);
  const shown: ShownClass = { ...one.class, archived: one.archived };
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {classes.length > 1 ? (
        <Link
          to="?tab=classes"
          className="text-muted-fg hover:text-fg text-ui inline-flex h-9 items-center gap-1.5 max-[767px]:h-10"
        >
          <ArrowLeft aria-hidden="true" className="size-3.75 flex-none" />
          {t("learning.classes.all")}
        </Link>
      ) : null}
      <ClassSwitcher
        label={t("learning.classes.pick")}
        classes={live}
        shown={shown}
        onChange={(id) => {
          if (id !== null) onPick(id);
        }}
      />
    </div>
  );
}

/**
 * ClassActs is what can be done to the one class on the screen: edit its
 * settings, unless it is archived, and take the content away when it is the
 * only class, since no row holds that then.
 */
export function ClassActs({
  archived,
  only,
  onAct,
}: Readonly<{
  archived: boolean;
  only: boolean;
  onAct: (act: ClassAct, opener: RefObject<HTMLElement | null>) => void;
}>) {
  const { t } = useTranslation();
  const edit = useRef<HTMLButtonElement>(null);
  const take = useRef<HTMLButtonElement>(null);
  return (
    <span className="flex gap-2">
      {archived ? null : (
        <Button
          ref={edit}
          variant="outline"
          className="shadow-card h-8.5 px-3"
          onClick={() => onAct("edit", edit)}
        >
          {t("learning.settings.edit")}
        </Button>
      )}
      {only ? (
        <Button
          ref={take}
          variant="outline"
          className="shadow-card h-8.5 px-3"
          onClick={() => onAct("remove", take)}
        >
          {t("learning.classes.remove")}
        </Button>
      ) : null}
    </span>
  );
}

/** TakeAwayDialog asks before a class loses the content, with what its students lose and keep. */
export function TakeAwayDialog({
  open,
  name,
  description,
  returnFocus,
  onTake,
  onTaken,
  onClose,
}: Readonly<{
  open: boolean;
  name: string;
  description: ReactNode;
  returnFocus: RefObject<HTMLElement | null>;
  onTake: () => Promise<unknown>;
  onTaken: () => void;
  onClose: () => void;
}>) {
  const { t } = useTranslation();
  const take = useMutation({
    mutationFn: onTake,
    onSuccess: () => {
      onClose();
      notify.success(t("learning.classes.removed", { name }));
      onTaken();
    },
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (next || take.isPending) return;
        take.reset();
        onClose();
      }}
      icon={UserMinus}
      title={t("learning.classes.removeTitle", { name })}
      description={description}
      confirmLabel={t("learning.classes.remove")}
      destructive
      pending={take.isPending}
      error={take.isError ? refusalOf(take.error, t) : null}
      returnFocus={returnFocus}
      onConfirm={() => take.mutate()}
    />
  );
}
