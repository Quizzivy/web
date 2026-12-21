import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Callout } from "@/components/shared/Callout";
import { Avatar } from "@/components/ui/avatar";
import { givenName } from "@/features/assignments/studentTime";
import { assignedTo } from "@/features/learning/figures";
import { AccessPill, isOwner } from "@/features/sharing";
import { PageHead } from "@/layouts/shell/PageHead";
import { useAuthStore } from "@/stores/auth";
import type { Course } from "../api";
import { CourseStatusBadge } from "./CourseStatusBadge";

/** COURSE_DOCK is the content width from which a course's side column stands beside its units. */
export const COURSE_DOCK = 800;

/**
 * CourseHead is a course's heading: what a colleague's grant allows, in one
 * band, then the title with whether it is out, its level and classes, and
 * the buttons. A colleague also reads whose course it is and their own
 * access. `classes` are the reader's classes that have the course, left out
 * until they are known.
 */
export function CourseHead({
  course,
  classes,
  actions,
}: Readonly<{
  course: Course;
  classes: readonly string[] | undefined;
  actions: ReactNode;
}>) {
  const { t } = useTranslation();
  const me = useAuthStore((state) => state.user);
  const name = givenName(course.owner.name);
  const facts = [
    ...(course.level === null ? [] : [t(`bank.level.${course.level}`)]),
    ...(classes === undefined ? [] : [assignedTo(classes, t)]),
  ];
  return (
    <>
      {course.access === "use" ? (
        <Callout lead={t("courses.course.useLead")}>
          {course.status === "published"
            ? t("courses.course.useRest")
            : t("courses.course.useDraftRest", { name })}
        </Callout>
      ) : null}
      {course.access === "edit" ? (
        <Callout lead={t("courses.course.editLead", { name })}>
          {t("courses.course.editRest", { name })}
        </Callout>
      ) : null}
      <PageHead
        title={course.title}
        status={<CourseStatusBadge status={course.status} />}
        actions={
          <div className="flex flex-wrap items-center gap-2 gap-x-2">{actions}</div>
        }
      >
        <p className="text-muted-fg flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          {facts.length === 0 ? null : <span>{facts.join(" · ")}</span>}
          {isOwner(course, me) ? null : (
            <span className="text-fg inline-flex items-center gap-2">
              <Avatar name={course.owner.name} size="sm" />
              {course.owner.name}
            </span>
          )}
          {course.access === "owner" ? null : <AccessPill access={course.access} />}
        </p>
      </PageHead>
    </>
  );
}
