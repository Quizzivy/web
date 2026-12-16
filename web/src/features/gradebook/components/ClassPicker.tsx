import { useTranslation } from "react-i18next";
import { GraduationCap } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { Gradebook } from "../api";
import { MAX_TABS } from "../heading";

/**
 * ClassPicker is the gradebook's classes: the deck's segmented tabs up to
 * five classes on a screen 768px wide or more, else one select with the
 * class's name beside a graduation cap, 280px wide or the full width on a
 * phone (R9 Gradebook Screen). An archived class opened by its address is
 * offered beside the others, so the picker always names the class shown.
 */
export function ClassPicker({
  data,
  wide,
  onChange,
}: Readonly<{ data: Gradebook; wide: boolean; onChange: (id: string) => void }>) {
  const { t } = useTranslation();
  const shown = data.class;
  if (shown === null) return null;
  const classes = data.classes.some((klass) => klass.id === shown.id)
    ? data.classes
    : [...data.classes, { id: shown.id, name: shown.name }];
  if (wide && classes.length <= MAX_TABS)
    return (
      <Segmented
        label={t("gradebook.page.classLabel")}
        value={shown.id}
        options={classes.map((klass) => ({ value: klass.id, label: klass.name }))}
        onChange={onChange}
        scroll
        className="self-start"
      />
    );
  return (
    <Select value={shown.id} onValueChange={onChange}>
      <SelectTrigger
        aria-label={t("gradebook.page.classLabel")}
        className={cn(
          "bg-card dark:bg-card min-w-0 gap-2 pr-2.5 pl-3",
          wide ? "h-9 w-70" : "h-10 w-full",
        )}
      >
        <GraduationCap aria-hidden="true" className="text-muted-fg size-3.75" />
        <span className="min-w-0 flex-1 truncate text-left font-medium">
          <SelectValue />
        </span>
      </SelectTrigger>
      <SelectContent>
        {classes.map((klass) => (
          <SelectItem key={klass.id} value={klass.id}>
            {klass.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
