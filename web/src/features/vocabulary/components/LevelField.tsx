import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Segmented } from "@/components/ui/segmented";
import type { WordListLevel } from "../api";
import { LIST_LEVELS } from "../input";

/** LevelField picks a list's level, Pre-A1 to C2; pressing the chosen one again leaves the list without a level. */
export function LevelField({
  value,
  onChange,
  disabled = false,
}: Readonly<{
  value: WordListLevel | null;
  onChange: (level: WordListLevel | null) => void;
  disabled?: boolean;
}>) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <span id={id} className="text-meta font-medium">
        {t("vocabulary.list.level")}
        <span className="text-muted-fg font-normal"> {t("formDialog.optional")}</span>
      </span>
      <Segmented
        label={t("vocabulary.list.level")}
        fill
        value={value ?? ""}
        options={LIST_LEVELS.map((level) => ({
          value: level,
          label: t(`bank.level.${level}`),
          disabled,
        }))}
        onChange={(next) => {
          const level = LIST_LEVELS.find((one) => one === next) ?? null;
          onChange(level === value ? null : level);
        }}
      />
    </div>
  );
}
