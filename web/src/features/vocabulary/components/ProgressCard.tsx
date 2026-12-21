import { useTranslation } from "react-i18next";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import type { WordBand, WordListStats } from "../api";
import { formatPercent } from "@/features/learning/figures";

const BANDS: readonly Readonly<{
  band: WordBand;
  count: keyof WordListStats["bands"];
  colour: string;
}>[] = [
  { band: "mastered", count: "mastered", colour: "bg-success" },
  { band: "learning", count: "learning", colour: "bg-brand" },
  { band: "hard", count: "hard", colour: "bg-danger" },
  { band: "not_started", count: "notStarted", colour: "bg-ring" },
];

/**
 * ProgressCard is how a list is going with the teacher's classes: the average
 * mastered, one bar in three colours whose empty end is the words nobody has
 * started, and a legend whose four counts add up to the list. Each of its
 * buttons filters the table to its words, and pressing it again shows them all.
 */
export function ProgressCard({
  stats,
  band,
  onBand,
}: Readonly<{
  stats: WordListStats;
  band: WordBand | null;
  onBand: (band: WordBand | null) => void;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const average =
    stats.masteredPercent === null ? "—" : formatPercent(stats.masteredPercent, locale);
  const summary = BANDS.map(
    (one) => t(`vocabulary.band.${one.band}`) + " " + String(stats.bands[one.count]),
  ).join(", ");
  return (
    <section
      aria-label={t("vocabulary.progress.bar")}
      className="bg-card shadow-card flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-xl border px-4 py-3"
    >
      <p className="text-ui font-semibold whitespace-nowrap tabular-nums">
        {t("vocabulary.progress.average", { pct: average })}
      </p>
      <div
        role="img"
        aria-label={summary}
        className="bg-muted flex h-2 min-w-30 flex-[1_1_160px] overflow-hidden rounded-lg"
      >
        {BANDS.filter((one) => one.band !== "not_started").map((one) => (
          <span
            key={one.band}
            data-band={one.band}
            className={cn("h-full", one.colour)}
            style={{
              width: `${stats.wordCount === 0 ? 0 : (stats.bands[one.count] / stats.wordCount) * 100}%`,
            }}
          />
        ))}
      </div>
      <div
        role="group"
        aria-label={t("vocabulary.progress.filter")}
        className="flex flex-wrap items-center gap-0.5"
      >
        {BANDS.map((one) => {
          const on = band === one.band;
          return (
            <button
              key={one.band}
              type="button"
              aria-pressed={on}
              onClick={() => onBand(on ? null : one.band)}
              className={cn(
                "text-meta inline-flex h-7 items-center gap-1.5 rounded-[0.4375rem] px-2.25 whitespace-nowrap transition-colors max-[767px]:h-9",
                on
                  ? "bg-muted text-fg font-medium"
                  : "text-muted-fg hover:bg-muted hover:text-fg",
              )}
            >
              <span
                aria-hidden="true"
                className={cn("size-2 flex-none rounded-full", one.colour)}
              />
              {t(`vocabulary.band.${one.band}`)}
              <span className="text-fg font-semibold tabular-nums">
                {new Intl.NumberFormat(locale).format(stats.bands[one.count])}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
