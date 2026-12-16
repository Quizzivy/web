import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { HOME_LIST } from "@/features/assignments/components/homeStyles";
import { ApiError } from "@/lib/api/errors";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { GradeRow } from "../../components/GradeRow";
import { SkillTiles } from "../../components/SkillTiles";
import { classParam, useStudentGrades } from "../../studentGrades";

const ALL = "all";

/** The widths of the skeleton's tiles and rows, as R9's states page draws them. */
const SKELETON = ["52%", "44%", "58%", "48%"] as const;

function GradesSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={t("common.loading")}
      className="flex flex-col gap-4.5"
    >
      <Skeleton className="h-9.5 w-70 max-w-full" />
      <div className="grid grid-cols-2 gap-3 min-[760px]:grid-cols-4">
        {SKELETON.map((width) => (
          <div
            key={width}
            className="flex flex-col gap-2.5 rounded-2xl border px-4 py-3.5"
          >
            <Skeleton className="h-2.75" style={{ width }} />
            <Skeleton className="h-5 w-12" />
            <Skeleton className="h-1.5 w-full" />
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl border">
        {SKELETON.map((width) => (
          <div
            key={width}
            className="flex items-center gap-3.5 border-t p-4 first:border-t-0"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-3.25" style={{ width }} />
              <Skeleton className="h-2.5 w-[32%]" />
            </span>
            <Skeleton className="h-4.5 w-21" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Notice is the page's one sentence, with "Thử lại" when Grades could not load. */
function Notice({
  children,
  action,
}: Readonly<{ children: string; action?: ReactNode }>) {
  return (
    <div className="bg-card flex flex-col items-center gap-3 rounded-2xl border border-dashed px-4.5 py-11 text-center">
      <p className="text-muted-fg text-ui max-w-[44ch] text-pretty">{children}</p>
      {action}
    </div>
  );
}

/**
 * GradesPage is the student's Grades (T-R9.9, the deck's `grades`, DG-97,
 * DG-83): a root destination at most 960px wide, headed "Điểm số" over
 * "Mọi kết quả, theo từng lớp.". From two classes with results, tabs of
 * "Tất cả lớp" and each class choose whose results show, and the address
 * keeps the choice (`?class=`); a class the student is no longer in falls
 * back to all of them. Then the average and a tile per skill, and the
 * results, newest first, each opening its result page, with "Xem thêm"
 * while there are more. A score the teacher has not shown is never in the
 * read, so a row reads "Đã nộp" and the tiles leave it out.
 *
 * The heading is there at once; while the read is on its way, the tabs,
 * tiles and rows wait in their own shapes; with nothing handed in, one
 * sentence; when the read fails, one sentence and "Thử lại". Nothing polls:
 * the page reads again when the window regains focus.
 */
export default function GradesPage() {
  useDisplayTimeZone();
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const classId = classParam(params.get("class"));
  const grades = useStudentGrades(classId);
  const summary = grades.summary;
  const gone =
    classId !== null && grades.error instanceof ApiError && grades.error.status === 404;

  useEffect(() => {
    if (gone)
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete("class");
          return next;
        },
        { replace: true },
      );
  }, [gone, setParams]);

  const choose = (value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === ALL) next.delete("class");
        else next.set("class", value);
        return next;
      },
      { replace: true },
    );

  let body: ReactNode;
  if (summary !== undefined && !(grades.isError && grades.switching)) {
    const tabs = summary.classes.length >= 2;
    body =
      grades.items.length === 0 && classId === null ? (
        <Notice>{t("student.grades.empty")}</Notice>
      ) : (
        <>
          {tabs && (
            <Segmented
              label={t("student.classesNav")}
              size="lg"
              scroll
              className="self-start"
              value={classId ?? ALL}
              onChange={choose}
              options={[
                { value: ALL, label: t("student.grades.allClasses") },
                ...summary.classes.map((entry) => ({
                  value: entry.id,
                  label: entry.name,
                })),
              ]}
            />
          )}
          <SkillTiles average={summary.average} skills={summary.skills} />
          {grades.items.length === 0 ? (
            <Notice>{t("student.grades.empty")}</Notice>
          ) : (
            <div className={HOME_LIST}>
              <ul>
                {grades.items.map((item) => (
                  <GradeRow
                    key={item.assignmentId}
                    item={item}
                    footed={grades.hasMore}
                  />
                ))}
              </ul>
              {grades.hasMore && (
                <div className="flex justify-center border-t px-4 py-3">
                  <Button
                    variant="outline"
                    className="max-[767px]:h-11"
                    disabled={grades.loadingMore}
                    onClick={grades.loadMore}
                  >
                    {t("notifications.bell.loadMore")}
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      );
  } else if (grades.isError && !gone) {
    body = (
      <div role="alert">
        <Notice
          action={
            <Button
              variant="outline"
              className="bg-card max-[767px]:h-11"
              onClick={() => void grades.refetch()}
            >
              <RotateCw aria-hidden="true" className="size-3.5" />
              {t("common.retry")}
            </Button>
          }
        >
          {t("student.grades.failed")}
        </Notice>
      </div>
    );
  } else body = <GradesSkeleton />;

  return (
    <div
      aria-busy={grades.switching || undefined}
      className="mx-auto flex w-full max-w-240 flex-col gap-4.5"
    >
      <div>
        <h1 className="text-stat min-[768px]:text-h1-student font-semibold tracking-[-0.02em]">
          {t("student.shell.grades")}
        </h1>
        <p className="text-muted-fg mt-1 text-base">{t("student.grades.lead")}</p>
      </div>
      {body}
    </div>
  );
}
