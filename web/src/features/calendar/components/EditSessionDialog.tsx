import { useMemo, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { FormDialog, type FormField } from "@/components/shared/form/FormDialog";
import { useMinute } from "@/hooks/useTick";
import { fromDateTimeInput, useDisplayTimeZone } from "@/lib/i18n/datetime";
import { formatDayMonth } from "@/lib/i18n/schedule";
import { useLocale } from "@/lib/i18n/useLocale";
import {
  CALENDAR_KEY,
  updateClassSession,
  type ClassSession,
  type SessionPatch,
} from "../api";
import {
  editSessionDefaults,
  lengthOptions,
  over,
  sessionOver,
  sessionPatch,
  type EditSessionValues,
} from "../session";
import { NOTE_LIMIT, tellField, tells, type Telling } from "../tellClass";

type EditValues = EditSessionValues & { tell: boolean };

/**
 * EditSessionDialog is "Sửa buổi này" (T-R8.11): the date, start, length,
 * room and note of one session, in the deck's form dialog. On a date of a
 * weekly series its first line says only this date changes. It sends only
 * what changed, and closes without a request when nothing did. "Báo cho lớp"
 * is on, and gone while the session is over both as it was and as it would be
 * (T-V11.4): the notice carries the note above it.
 */
export function EditSessionDialog({
  session,
  students,
  onOpenChange,
  returnFocus,
}: Readonly<{
  session: ClassSession | null;
  /** How many students the class has, undefined while that is unread. */
  students: number | undefined;
  onOpenChange: (open: boolean) => void;
  returnFocus?: RefObject<HTMLElement | null> | undefined;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const zone = useDisplayTimeZone();
  const client = useQueryClient();
  const now = useMinute(session !== null) * 60_000;
  const initial = useMemo(
    () => (session ? { ...editSessionDefaults(session, zone), tell: true } : null),
    [session, zone],
  );
  const telling = useMemo(
    (): Telling<EditValues> => ({
      students: () => students,
      matters: ({ date, time, dur }) =>
        session !== null &&
        (!sessionOver(session, now) ||
          (date !== "" &&
            time !== "" &&
            !over(fromDateTimeInput(`${date}T${time}`, zone), Number(dur), now))),
    }),
    [now, session, students, zone],
  );
  const save = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: SessionPatch }) =>
      updateClassSession(id, patch),
    onSuccess: async () => {
      onOpenChange(false);
      await client.invalidateQueries({ queryKey: CALENDAR_KEY });
    },
  });
  const fields = useMemo(
    (): readonly FormField<EditValues>[] => [
      {
        kind: "date",
        name: "date",
        label: t("calendar.session.edit.date"),
        required: true,
        noOptional: true,
      },
      {
        kind: "time",
        name: "time",
        label: t("calendar.session.edit.start"),
        required: true,
        noOptional: true,
      },
      {
        kind: "seg",
        name: "dur",
        label: t("calendar.session.edit.length"),
        options: lengthOptions(session?.durationMinutes ?? 90).map((n) => ({
          value: n,
          label: t("calendar.new.minutes", { n }),
        })),
      },
      {
        kind: "text",
        name: "room",
        label: t("calendar.session.edit.room"),
        placeholder: t("calendar.new.roomPlaceholder"),
        maxLength: 60,
        noOptional: true,
      },
      {
        kind: "text",
        name: "note",
        label: t("calendar.session.edit.note"),
        placeholder: t("calendar.session.edit.notePlaceholder"),
        maxLength: NOTE_LIMIT,
      },
      tellField(t, telling),
    ],
    [session, t, telling],
  );
  return (
    <FormDialog
      open={session !== null}
      onOpenChange={(next) => {
        if (!next) save.reset();
        onOpenChange(next);
      }}
      title={
        session
          ? t("calendar.session.edit.title", {
              date: formatDayMonth(session.date, locale),
            })
          : ""
      }
      description={
        session?.seriesId != null ? t("calendar.session.edit.desc") : undefined
      }
      icon={Pencil}
      initial={initial ?? editBlank}
      fields={fields}
      submitLabel={t("calendar.session.edit.save")}
      pending={save.isPending}
      error={save.isError ? t("calendar.session.failed") : null}
      returnFocus={returnFocus}
      onSubmit={(values) => {
        if (session === null || initial === null || save.isPending) return;
        const patch = sessionPatch(initial, values);
        if (patch === null) onOpenChange(false);
        else
          save.mutate({
            id: session.id,
            patch: tells(values, telling) ? { ...patch, notify: true } : patch,
          });
      }}
    />
  );
}

const editBlank: EditValues = {
  date: "",
  time: "",
  dur: "90",
  room: "",
  note: "",
  tell: true,
};
