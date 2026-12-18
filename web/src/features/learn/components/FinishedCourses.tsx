import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ChevronDown, ChevronRight, CircleCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StudentCourseCard } from "../api";
import { coursePath } from "../paths";
import { courseMeta } from "./CourseCard";

/** FinishedCourses folds the courses a student has finished into one row under the others. */
export function FinishedCourses({
  courses,
}: Readonly<{ courses: readonly StudentCourseCard[] }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const list = useId();
  return (
    <li className="bg-card shadow-card rounded-2xl border">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={list}
        onClick={() => setOpen((shown) => !shown)}
        className={cn(
          "hover:bg-muted text-ui flex min-h-12 w-full items-center gap-2.5 rounded-t-[13px] px-4 text-left font-medium",
          !open && "rounded-b-[13px]",
        )}
      >
        <CircleCheck
          aria-hidden="true"
          className="text-success size-[1.0625rem] flex-none"
        />
        <span className="flex-1">
          {t("student.learn.finished", { count: courses.length })}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn("text-muted-fg size-4 flex-none", open && "rotate-180")}
        />
      </button>
      <ul id={list} hidden={!open}>
        {courses.map((course) => (
          <li key={course.id} className="group/row border-t">
            <Link
              to={coursePath(course.id)}
              className="hover:bg-muted flex items-center gap-3.5 px-4 py-3 group-last/row:rounded-b-[13px]"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words">{course.title}</span>{" "}
                <span className="text-muted-fg text-meta block break-words">
                  {courseMeta(course, t)}
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="text-muted-fg size-4 flex-none"
              />
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}
