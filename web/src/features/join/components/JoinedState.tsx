import { useTranslation } from "react-i18next";
import { ArrowRight, Check, CircleAlert, RotateCw } from "lucide-react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { saveJoinContext, type JoinOutcome } from "../context";

/**
 * JoinedState is the end of a join: the class the student is now in, or, when
 * the enrolment failed, the server's reason. The way on is the student's
 * classes, and after a failure first to try again (T-R11.23): that joins at
 * once when the request may now go through, and otherwise opens the form on
 * the code, which says what is wrong with it and takes another.
 */
export function JoinedState({
  outcome,
  code,
}: Readonly<{ outcome: JoinOutcome; code: string }>) {
  const { t } = useTranslation();
  const joined = outcome.kind === "joined";
  const Icon = joined ? Check : CircleAlert;
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <span
        className={cn(
          "grid size-14 place-items-center rounded-3xl",
          joined ? "bg-success-soft text-success-ink" : "bg-muted text-fg",
        )}
      >
        <Icon aria-hidden="true" className="size-7" />
      </span>
      <div>
        <h1 className="text-h1 text-balance break-words">
          {t(joined ? "join.joined.title" : "join.joined.failedTitle", {
            className: outcome.className,
          })}
        </h1>
        {outcome.kind === "joined" ? (
          <p className="text-muted-fg text-body mt-1.5">
            {t("join.joined.body", { teacherName: outcome.teacherName })}
          </p>
        ) : (
          <p role="alert" className="text-muted-fg text-body mt-1.5">
            {outcome.message}
          </p>
        )}
      </div>
      {outcome.kind === "failed" && (
        <Button asChild size="xl" className="h-12 self-stretch">
          <Link
            to={`/join/${code}`}
            replace
            onClick={() => {
              if (outcome.again !== null) saveJoinContext(outcome.again);
            }}
          >
            <RotateCw aria-hidden="true" className="size-[17px]" />
            {t("common.retry")}
          </Link>
        </Button>
      )}
      <Button
        asChild
        size="xl"
        variant={joined ? "default" : "outline"}
        className={cn("h-12 self-stretch", !joined && "bg-card hover:bg-muted")}
      >
        <Link to="/classes">
          {t("join.goToClasses")}
          <ArrowRight aria-hidden="true" className="size-[17px]" />
        </Link>
      </Button>
    </div>
  );
}
