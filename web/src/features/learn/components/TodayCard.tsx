import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ArrowRight, Check, Layers } from "lucide-react";
import { IconTile } from "@/components/shared/IconTile";
import { Button } from "@/components/ui/button";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { useLocale } from "@/lib/i18n/useLocale";
import type { FlashcardsHome } from "../api";
import { sessionPath } from "../paths";
import { dueSplit, nextReview, todayIn } from "../practice";
import { WeekStrip } from "./WeekStrip";

/**
 * TodayCard is the day's task at the top of Learn: how many words, how many of
 * them new, about how long, and the button that starts the session. With
 * nothing left it stays in its place and says when the next words come. Under
 * it, the days practised in a row and the week.
 */
export function TodayCard({ home }: Readonly<{ home: FlashcardsHome }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const today = todayIn(useDisplayTimeZone());
  const due = home.dueToday.total;
  const line = due > 0 ? dueSplit(home, t) : nextReview(home.nextDue, today, locale, t);
  const streak = home.streak.current;
  return (
    <section className="bg-card shadow-card flex flex-wrap items-center gap-4 rounded-2xl border p-4 min-[768px]:px-5 min-[768px]:py-4.5">
      <IconTile
        icon={due > 0 ? Layers : Check}
        size={44}
        tone={due > 0 ? "accent" : "success"}
      />
      <div className="min-w-0 flex-[1_1_220px]">
        <h2 className="text-stat-sm leading-[1.35] font-semibold">
          {due > 0
            ? t("student.learn.words", { count: due })
            : t("student.learn.doneToday")}
        </h2>
        {line === null ? null : (
          <p className="text-muted-fg text-ui text-pretty">{line}</p>
        )}
      </div>
      {due > 0 ? (
        <Button
          asChild
          size="lg"
          className="h-11 flex-[1_1_100%] min-[768px]:flex-none"
        >
          <Link to={sessionPath()}>
            {t("student.learn.start")}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      ) : null}
      <div className="flex flex-[1_1_100%] flex-wrap items-center gap-x-5 gap-y-3 border-t pt-3.5">
        <p className="text-muted-fg min-w-0 flex-[1_1_160px] text-sm">
          {streak > 0
            ? t("student.learn.streak", { count: streak })
            : t("student.learn.noStreak")}
        </p>
        <div className="flex-[1_1_260px] min-[768px]:max-w-75">
          <WeekStrip week={home.streak.week} />
        </div>
      </div>
    </section>
  );
}
