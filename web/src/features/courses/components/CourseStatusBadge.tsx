import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { LearnStatus } from "../api";

/** CourseStatusBadge says whether a course or a lesson is out, with a dot as the deck's Courses draws it. */
export function CourseStatusBadge({ status }: Readonly<{ status: LearnStatus }>) {
  const { t } = useTranslation();
  const out = status === "published";
  return (
    <Badge variant={out ? "success" : "outline"} className="rounded-full">
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 flex-none rounded-full",
          out ? "bg-success" : "bg-border",
        )}
      />
      {t(out ? "courses.published" : "courses.draft")}
    </Badge>
  );
}
