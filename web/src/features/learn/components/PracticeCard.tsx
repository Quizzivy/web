import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ArrowRight, Check, Layers } from "lucide-react";
import { IconTile } from "@/components/shared/IconTile";
import { Button } from "@/components/ui/button";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { useLocale } from "@/lib/i18n/useLocale";
import type { FlashcardsHome } from "../api";
import { sessionPath } from "../paths";
import { dayTask, todayIn } from "../practice";
import { WeekStrip } from "./WeekStrip";

/**
 * PracticeCard is Home's share of Learn: today's words, the week, and the
 * button that starts the session at once. With nothing left it says when the
 * next words come, and has no button.
 */
export function PracticeCard({ home }: Readonly<{ home: FlashcardsHome }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const today = todayIn(useDisplayTimeZone());
  const heading = useId();
  const { due, title, line } = dayTask(home, today, locale, t);
  return (
    <section aria-labelledby={heading} className="flex min-w-0 flex-col gap-2.5">
      <h2 id={heading} className="text-title leading-normal font-semibold">
        {t("student.home.practice")}
      </h2>
      <div className="bg-card shadow-card flex flex-col gap-4 rounded-2xl border p-4">
        <div className="flex items-center gap-3.5">
          <IconTile
            icon={due ? Layers : Check}
            size={44}
            tone={due ? "accent" : "success"}
          />
          <div className="min-w-0 flex-1">
            <p className="text-title leading-[1.35] font-semibold">{title}</p>
            {line === null ? null : (
              <p className="text-muted-fg text-sm text-pretty">{line}</p>
            )}
          </div>
        </div>
        <WeekStrip week={home.streak.week} />
        {due ? (
          <Button asChild size="lg" className="h-11 w-full">
            <Link to={sessionPath()}>
              {t("student.home.review")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </div>
    </section>
  );
}
