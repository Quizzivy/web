import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { UserPlus, UsersRound } from "lucide-react";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatAgo, formatDateTime } from "@/lib/i18n/datetime";
import { useLocale } from "@/lib/i18n/useLocale";
import type { WordListSummary } from "../api";
import { assignedTo, formatPercent } from "@/features/learning/figures";

/**
 * WordListCard is one list on Vocabulary: its level and when it changed, its
 * name, its words and the classes that have it, and how much of it their
 * students have mastered, a dash when nothing can be said. The whole card
 * opens the list; Share, which says how many teachers have the list, sits
 * above that link, for a reader who may share.
 */
export function WordListCard({
  list,
  onShare,
}: Readonly<{
  list: WordListSummary;
  onShare?: ((list: WordListSummary) => void) | undefined;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const mastered = list.masteredPercent;
  const shared = list.sharedWith > 0;
  const ShareIcon = shared ? UsersRound : UserPlus;
  return (
    <article
      data-word-list={list.id}
      className="bg-card shadow-card hover:border-ring relative flex min-w-0 flex-col gap-3 rounded-xl border p-4 transition-colors duration-150"
    >
      <div className="flex min-h-6.5 items-center justify-between gap-2">
        {list.level === null ? (
          <span />
        ) : (
          <Badge
            variant="outline"
            className="h-auto rounded-full px-2 py-px font-normal"
          >
            {t(`bank.level.${list.level}`)}
          </Badge>
        )}
        <span className="flex min-w-0 items-center gap-2">
          <span
            title={formatDateTime(list.updatedAt, locale)}
            className="text-muted-fg truncate text-xs"
          >
            {formatAgo(list.updatedAt, locale, t("common.agoNow"))}
          </span>
          {onShare === undefined ? null : (
            <Button
              type="button"
              variant="outline"
              size="xs"
              data-word-list-share={list.id}
              aria-label={
                shared
                  ? t("sharing.entry.manage", { count: list.sharedWith })
                  : t("sharing.entry.shareNamed", { name: list.name })
              }
              className="rounded-seg relative z-10 flex-none shadow-none max-[767px]:h-9"
              onClick={() => onShare(list)}
            >
              <ShareIcon aria-hidden="true" />
              {shared
                ? t("sharing.entry.shared", { count: list.sharedWith })
                : t("sharing.share")}
            </Button>
          )}
        </span>
      </div>
      <div className="min-w-0">
        <h2 className="text-md leading-[1.35] font-semibold wrap-anywhere">
          <Link
            to={`/teacher/vocabulary/${list.id}`}
            className="after:absolute after:inset-0 after:rounded-xl"
          >
            {list.name}
          </Link>
        </h2>
        <p className="text-muted-fg text-meta mt-0.5 wrap-anywhere">
          {t("vocabulary.words", { count: list.wordCount })} ·{" "}
          {assignedTo(
            list.classes.map((klass) => klass.name),
            t,
          )}
        </p>
      </div>
      <div className="text-muted-fg text-meta mt-auto flex items-center gap-2.5">
        <span className="whitespace-nowrap">{t("vocabulary.mastered")}</span>
        {mastered === null ? (
          <span aria-hidden="true" className="bg-muted h-1.5 flex-1 rounded-md" />
        ) : (
          <ProgressBar
            value={mastered}
            label={t("vocabulary.masteredOf", { name: list.name })}
            className="flex-1"
          />
        )}
        <span className="text-fg w-9 text-right font-medium tabular-nums">
          {mastered === null ? "—" : formatPercent(mastered, locale)}
        </span>
      </div>
    </article>
  );
}
