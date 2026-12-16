import { useTranslation } from "react-i18next";
import {
  ClassSwitcher,
  type ShownClass,
  type SwitchClass,
} from "@/features/classes/components/ClassSwitcher";

/** ReportClass is a class the menu offers: the caller's own. */
export type ReportClass = SwitchClass;

/**
 * ClassMenu chooses whose report it is (DG-70): the shared ClassSwitcher
 * with "All classes" first, then the caller's classes (R9 One Class Picker,
 * web issue 208). With one class it is that class's name, since "All
 * classes" and the class are the same report. `shown` null is every class;
 * an archived class opened by its address is named and listed last. The
 * choice is the address's `?class=`.
 */
export function ClassMenu({
  classes,
  shown,
  onChange,
}: Readonly<{
  classes: readonly ReportClass[];
  shown: ShownClass | null;
  onChange: (classId: string | null) => void;
}>) {
  const { t } = useTranslation();
  return (
    <ClassSwitcher
      label={t("reports.classMenu")}
      classes={classes}
      shown={shown}
      all={t("reports.allClasses")}
      onChange={onChange}
    />
  );
}
