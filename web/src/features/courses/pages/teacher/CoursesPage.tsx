import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { Plus, RotateCw } from "lucide-react";
import { CardGrid } from "@/components/shared/CardGrid";
import { SearchInput, TOOLBAR_SEARCH } from "@/components/shared/SearchInput";
import { Pager } from "@/components/shared/data/Pager";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { EmptyCard } from "@/features/learning/components/EmptyCard";
import { ShareDialog, useCanShare } from "@/features/sharing";
import { trimmed, useDebouncedInput } from "@/hooks/useDebouncedInput";
import { useListFilters } from "@/hooks/useListFilters";
import { usePage } from "@/hooks/usePage";
import { PageHead } from "@/layouts/shell/PageHead";
import { notify } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  COURSES_KEY,
  coursesQuery,
  type CourseSummary,
  type LearnStatus,
} from "../../api";
import { CourseCard } from "../../components/CourseCard";
import { NewCourseDialog } from "../../components/NewCourseDialog";
import { CardsSkeleton } from "../../components/Skeletons";

const HEAD_BUTTON = "shadow-card h-9 max-[767px]:h-10";

const SEARCH = cn(
  TOOLBAR_SEARCH,
  "flex-[0_1_280px] max-[767px]:flex-[1_1_100%] [&_input]:h-8.5 max-[767px]:[&_input]:h-10 [&_svg]:top-[9.5px] max-[767px]:[&_svg]:top-[12.5px]",
);

const TABS = ["all", "published", "draft"] as const;

function statusOf(value: string | null): LearnStatus | null {
  return value === "published" || value === "draft" ? value : null;
}

/**
 * CoursesPage is the teacher's own courses at /teacher/courses: a card each,
 * the most recently changed first, with All, Published and Drafts and their
 * counts, a search by title, and "New course", which opens the course it
 * made. Before any course it is one sentence and one button; while loading,
 * the cards' own shape; and when it cannot load, one sentence and "Retry".
 */
export default function CoursesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const canShare = useCanShare();
  const { params, setFilter } = useListFilters();
  const query = params.get("q") ?? "";
  const status = statusOf(params.get("status"));
  const [typed, setTyped] = useDebouncedInput(
    query,
    (value) => setFilter("q", value),
    trimmed,
  );
  const q = query.trim();
  const [page] = usePage(`${q}:${status ?? ""}`);
  const [creating, setCreating] = useState(false);
  const [sharing, setSharing] = useState<CourseSummary | null>(null);
  const create = useRef<HTMLButtonElement>(null);
  const courses = useQuery({
    ...coursesQuery({ status, q, page }),
    placeholderData: keepPreviousData,
  });
  const data = courses.data;
  const none = data !== undefined && q === "" && data.counts.all === 0;

  const body = () => {
    if (courses.isError && data === undefined)
      return (
        <EmptyCard
          alert
          action={
            <Button
              variant="outline"
              className={HEAD_BUTTON}
              onClick={() => void courses.refetch()}
            >
              <RotateCw aria-hidden="true" />
              {t("common.retry")}
            </Button>
          }
        >
          {t("courses.listFailed")}
        </EmptyCard>
      );
    if (data === undefined) return <CardsSkeleton />;
    if (none)
      return (
        <EmptyCard
          action={
            <Button
              variant="outline"
              className={HEAD_BUTTON}
              onClick={() => setCreating(true)}
            >
              <Plus aria-hidden="true" />
              {t("courses.course.new")}
            </Button>
          }
        >
          {t("courses.empty")}
        </EmptyCard>
      );
    if (data.items.length === 0 && q !== "")
      return (
        <EmptyCard
          action={
            <Button
              variant="outline"
              className={HEAD_BUTTON}
              onClick={() => setTyped("")}
            >
              {t("vocabulary.clearSearch")}
            </Button>
          }
        >
          {t("courses.noMatch", { q })}
        </EmptyCard>
      );
    if (data.items.length === 0)
      return (
        <EmptyCard>
          {t(status === "draft" ? "courses.emptyDrafts" : "courses.emptyPublished")}
        </EmptyCard>
      );
    return (
      <CardGrid
        label={t("teacherShell.nav.courses")}
        items={data.items}
        itemKey={(course) => course.id}
        min={300}
      >
        {(course) => (
          <CourseCard
            course={course}
            onShare={canShare(course) ? setSharing : undefined}
          />
        )}
      </CardGrid>
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHead
        title={t("teacherShell.nav.courses")}
        description={t("courses.sub")}
        actions={
          <Button
            ref={create}
            className="h-9 max-[767px]:h-10"
            onClick={() => setCreating(true)}
          >
            <Plus aria-hidden="true" />
            {t("courses.course.new")}
          </Button>
        }
      />
      {data === undefined || none ? null : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmented
            label={t("courses.tabs.label")}
            scroll
            value={status ?? "all"}
            options={TABS.map((value) => ({
              value,
              label: t(`courses.tabs.${value}`),
              count: data.counts[value],
            }))}
            onChange={(next) => setFilter("status", next === "all" ? "" : next)}
          />
          <SearchInput
            className={SEARCH}
            value={typed}
            onChange={setTyped}
            placeholder={t("courses.search")}
          />
        </div>
      )}
      {body()}
      {data !== undefined && data.total > data.pageSize ? (
        <Pager
          page={data.page}
          pageSize={data.pageSize}
          total={data.total}
          noun={(n) => t("courses.noun", { count: n })}
        />
      ) : null}

      <NewCourseDialog
        open={creating}
        onOpenChange={setCreating}
        returnFocus={create}
        onSaved={(course) => {
          setCreating(false);
          notify.success(t("courses.course.created"));
          void client.invalidateQueries({ queryKey: COURSES_KEY });
          void navigate(`/teacher/courses/${course.id}`);
        }}
      />
      {sharing === null ? null : (
        <ShareDialog
          open
          onOpenChange={(next) => {
            if (!next) setSharing(null);
          }}
          kind="course"
          resourceId={sharing.id}
          name={sharing.title}
          description={[
            t("courses.units", { count: sharing.unitCount }),
            t("courses.lessons", { count: sharing.lessonCount }),
          ].join(" · ")}
          onSharedChange={() =>
            void client.invalidateQueries({ queryKey: COURSES_KEY })
          }
        />
      )}
    </div>
  );
}
