import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { WordImportResult, WordImportRow } from "../api";
import { PARTS_OF_SPEECH } from "../input";
import { rowReason } from "../words";

function partName(row: WordImportRow): (typeof PARTS_OF_SPEECH)[number] | undefined {
  return PARTS_OF_SPEECH.find((part) => part === row.partOfSpeech);
}

function PreviewRow({ row }: Readonly<{ row: WordImportRow }>) {
  const { t } = useTranslation();
  const part = partName(row);
  const kept = row.outcome === "added";
  return (
    <li
      data-outcome={row.outcome}
      className={cn(
        "flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t px-3 py-2.25 first:border-t-0",
        !kept && "text-muted-fg",
      )}
    >
      <span className="min-w-0 flex-[1_1_130px] font-semibold wrap-anywhere">
        {row.term === "" ? "—" : row.term}
        <span className="text-muted-fg ml-1.5 text-xs font-normal italic">
          {part === undefined ? "—" : t(`vocabulary.pos.${part}`)}
        </span>
      </span>
      <span className="min-w-0 flex-[1_1_130px] wrap-anywhere">{row.meaning}</span>
      {kept ? null : (
        <span
          className={cn(
            "flex-[1_1_100%] text-xs",
            row.outcome === "rejected" ? "text-danger-ink" : "text-muted-fg",
          )}
        >
          {row.outcome === "rejected"
            ? t("vocabulary.import.line", { row: row.row, reason: rowReason(row, t) })
            : t("vocabulary.import.already")}
        </span>
      )}
    </li>
  );
}

/**
 * WordPreview shows what an import will do before anything is added: how many
 * words go in, how many the list has already and how many rows have a
 * problem; then the rows in their own order, each one that stays out with its
 * reason; and, under them, how many words are not listed. `source` words what
 * to do about a row with a problem.
 */
export function WordPreview({
  result,
  source,
}: Readonly<{ result: WordImportResult; source: "text" | "file" }>) {
  const { t } = useTranslation();
  const more = result.added + result.skipped + result.rejected - result.rows.length;
  const figures = [
    t("vocabulary.import.willAdd", { count: result.added }),
    t("vocabulary.import.hasAlready", { count: result.skipped }),
    t("vocabulary.import.refused", { count: result.rejected }),
  ];
  return (
    <div className="flex flex-col gap-2">
      <p role="status" className="text-sm font-medium">
        {figures.join(" · ")}
      </p>
      <div className="overflow-hidden rounded-lg border text-sm">
        <ul aria-label={t("vocabulary.import.rows")}>
          {result.rows.map((row) => (
            <PreviewRow key={row.row} row={row} />
          ))}
        </ul>
        {more > 0 ? (
          <p className="bg-muted text-muted-fg text-meta border-t px-3 py-2.25">
            {t("vocabulary.import.more", { count: more })}
          </p>
        ) : null}
      </div>
      {result.rejected > 0 ? (
        <p className="text-muted-fg text-xs leading-[1.45]">
          {t(
            source === "file"
              ? "vocabulary.import.fixFile"
              : "vocabulary.import.fixText",
          )}
        </p>
      ) : null}
      {result.added === 0 ? (
        <p className="text-sm">{t("vocabulary.import.nothing")}</p>
      ) : null}
    </div>
  );
}
