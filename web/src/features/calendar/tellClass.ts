import { useQuery } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import type { FormField } from "@/components/shared/form/FormDialog";
import { fetchClasses } from "@/features/classes/api";
import { PICKER_KEY } from "./newSession";

/** NOTE_LIMIT is the longest note a session or a notice of one carries. */
export const NOTE_LIMIT = 200;

/**
 * TellValues are the two answers every dialog that changes a class's sessions
 * asks for (T-V11.4): whether the class is told, and the short note that goes
 * with the notice.
 */
export type TellValues = { tell: boolean; say: string };

/**
 * Telling is what a dialog knows of who would be told: how many students the
 * class has, undefined while that is unread, and whether the change `values`
 * make is one the server tells, which one to a session that is over is not.
 */
export type Telling<V> = Readonly<{
  students: (values: V) => number | undefined;
  matters: (values: V) => boolean;
}>;

/** asksToTell reports whether the box shows: there is somebody to tell, of something still to come. */
export function asksToTell<V>(values: V, telling: Telling<V>): boolean {
  return telling.matters(values) && telling.students(values) !== 0;
}

/** tells reports whether the class is told of the change `values` make. */
export function tells<V extends { tell: boolean }>(
  values: V,
  telling: Telling<V>,
): boolean {
  return values.tell && asksToTell(values, telling);
}

/** toldBody is what a request says of telling the class, with `note` when one was written; nothing when it is not told. */
export function toldBody<V extends TellValues>(
  values: V,
  telling: Telling<V>,
): { notify?: true; note?: string } {
  if (!tells(values, telling)) return {};
  const note = values.say.trim();
  return { notify: true, ...(note === "" ? {} : { note }) };
}

/** tellField is the box, ticked by the dialog's own defaults, with who hears of it and when. */
export function tellField<V extends { tell: boolean }>(
  t: TFunction,
  telling: Telling<V>,
): FormField<{ tell: boolean }> {
  return {
    kind: "toggle",
    name: "tell",
    text: t("calendar.tell.label"),
    when: (values) => asksToTell(values as V, telling),
    hint: (values) => {
      const count = telling.students(values as V);
      return count === undefined
        ? t("calendar.tell.hint")
        : t("calendar.tell.hintCount", { count });
    },
  };
}

/** tellFields are the box and, while it is ticked, the note. */
export function tellFields<V extends TellValues>(
  t: TFunction,
  telling: Telling<V>,
): readonly FormField<TellValues>[] {
  return [
    tellField(t, telling),
    {
      kind: "text",
      name: "say",
      label: t("calendar.session.edit.note"),
      placeholder: t("calendar.tell.notePlaceholder"),
      maxLength: NOTE_LIMIT,
      when: (values) => tells(values as V, telling),
    },
  ];
}

/** useClassSize is how many students a class of the caller's has, undefined until it is read. */
export function useClassSize(classId: string | undefined): number | undefined {
  const { data } = useQuery({
    queryKey: PICKER_KEY,
    queryFn: ({ signal }) => fetchClasses({ limit: 100 }, signal),
    enabled: classId !== undefined,
  });
  return data?.items.find((klass) => klass.id === classId)?.studentCount;
}
