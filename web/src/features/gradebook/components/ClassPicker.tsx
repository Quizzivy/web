import { useTranslation } from "react-i18next";
import { ClassSwitcher } from "@/features/classes/components/ClassSwitcher";
import type { Gradebook } from "../api";

/**
 * ClassPicker is the gradebook's class: the shared ClassSwitcher over the
 * read's classes (R9 One Class Picker, web issue 208). One class is its
 * name; two or more are one button whose list searches from eight. An
 * archived class opened by its address is named, marked, and listed last,
 * so the picker always names the class shown.
 */
export function ClassPicker({
  data,
  onChange,
}: Readonly<{ data: Gradebook; onChange: (id: string) => void }>) {
  const { t } = useTranslation();
  if (data.class === null) return null;
  return (
    <ClassSwitcher
      label={t("gradebook.page.classLabel")}
      classes={data.classes}
      shown={data.class}
      onChange={(id) => {
        if (id !== null) onChange(id);
      }}
    />
  );
}
