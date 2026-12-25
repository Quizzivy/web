import { useMemo, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog, type FormField } from "@/components/shared/form/FormDialog";
import { useMinute } from "@/hooks/useTick";
import { formatDayMonth } from "@/lib/i18n/schedule";
import { useLocale } from "@/lib/i18n/useLocale";
import { blankAsNull } from "@/features/classes/classFields";
import type { ClassSession, SessionPatch } from "../api";
import { sessionOver } from "../session";
import {
  tellField,
  tellFields,
  tells,
  type Telling,
  type TellValues,
} from "../tellClass";

/** Told is what the question's answer says of the class: whether it is told, and the session's note when that changed. */
export type Told = Pick<SessionPatch, "notify" | "note">;

const KEYS = {
  cancel: {
    title: "calendar.session.cancelConfirm.title",
    body: "calendar.session.cancelConfirm.body",
    keep: "calendar.session.cancelConfirm.keep",
    confirm: "calendar.session.cancelConfirm.confirm",
  },
  restore: {
    title: "calendar.session.restoreConfirm.title",
    body: "calendar.session.restoreConfirm.body",
    keep: "common.cancel",
    confirm: "calendar.session.restoreConfirm.confirm",
  },
  delete: {
    title: "calendar.session.delete.title",
    body: "calendar.session.delete.body",
    keep: "common.cancel",
    confirm: "calendar.session.delete.confirm",
  },
} as const;

/**
 * ConfirmSessionDialog asks before one session is cancelled, restored or
 * deleted, and whether the class is told (T-V11.4): "Báo cho lớp" is on, and
 * gone for a session that is over. A cancelled and a restored session keep
 * their note, which the notice carries, so the note shows as it stands and can
 * be written anew; a deleted one has none.
 */
export function ConfirmSessionDialog({
  kind,
  session,
  today,
  students,
  pending,
  error,
  onOpenChange,
  onConfirm,
  returnFocus,
}: Readonly<{
  kind: keyof typeof KEYS;
  session: ClassSession | null;
  today: string;
  /** How many students the class has, undefined while that is unread. */
  students: number | undefined;
  pending: boolean;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (session: ClassSession, told: Told) => void;
  returnFocus?: RefObject<HTMLElement | null> | undefined;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const now = useMinute(session !== null) * 60_000;
  const keys = KEYS[kind];
  const note = session?.note ?? "";
  const initial = useMemo((): TellValues => ({ tell: true, say: note }), [note]);
  const telling = useMemo(
    (): Telling<TellValues> => ({
      students: () => students,
      matters: () => session !== null && !sessionOver(session, now),
    }),
    [now, session, students],
  );
  const fields = useMemo(
    (): readonly FormField<TellValues>[] =>
      kind === "delete" ? [tellField(t, telling)] : tellFields(t, telling),
    [kind, t, telling],
  );
  return (
    <FormDialog
      open={session !== null}
      onOpenChange={onOpenChange}
      title={t(keys.title, { date: formatDayMonth(session?.date ?? today, locale) })}
      description={t(keys.body)}
      danger={kind === "delete"}
      alert={kind === "delete"}
      initial={initial}
      fields={fields}
      cancelLabel={t(keys.keep)}
      submitLabel={t(keys.confirm)}
      pending={pending}
      error={error}
      returnFocus={returnFocus}
      onSubmit={(values) => {
        if (session === null || pending) return;
        const told = tells(values, telling);
        const changed = kind !== "delete" && values.say.trim() !== note.trim();
        onConfirm(session, {
          ...(told ? { notify: true } : {}),
          ...(told && changed ? { note: blankAsNull(values.say) } : {}),
        });
      }}
    />
  );
}
