import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GRADEBOOK_QUERY_ROOT } from "@/features/assignments/components/GradebookDialog";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { PageHead } from "@/layouts/shell/PageHead";
import { parsePage } from "@/lib/pagination";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import { gradebookQuery, pageOfStudent, type Gradebook } from "../../api";
import { ClassPicker } from "../../components/ClassPicker";
import { ExportGradebookDialog } from "../../components/ExportGradebookDialog";
import { GradebookTable } from "../../components/GradebookTable";
import {
  GradebookFailed,
  GradebookLoading,
  NoClasses,
  NoWork,
} from "../../components/GradebookStates";
import { GradeLegend } from "../../components/GradeLegend";
import { ALL_TERMS, TermMenu } from "../../components/TermMenu";
import { currentTermOf, gradebookSub, termName } from "../../heading";

type Change = (next: Record<string, string | null>) => void;

function Frame({
  description,
  actions,
  wide = true,
  children,
}: Readonly<{
  description?: string;
  actions?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}>) {
  const { t } = useTranslation();
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <PageHead
        title={t("gradebook.title")}
        description={description}
        actions={wide ? actions : undefined}
      >
        {wide || actions === undefined ? null : <div className="mt-3">{actions}</div>}
      </PageHead>
      {children}
    </div>
  );
}

function GradebookView({
  data,
  student,
  wide,
  onChange,
}: Readonly<{
  data: Gradebook & { class: NonNullable<Gradebook["class"]> };
  student: string | null;
  wide: boolean;
  onChange: Change;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [exporting, setExporting] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const exportButton = useRef<HTMLButtonElement>(null);
  const holding = currentTermOf(data, new Date());
  if (holding !== null && holding !== currentId) setCurrentId(holding);

  const tools = (
    <div className="flex min-w-0 items-center gap-2">
      {data.terms.length > 0 ? (
        <TermMenu
          terms={data.terms}
          value={data.term?.id ?? ALL_TERMS}
          currentId={currentId}
          onChange={(value) => onChange({ term: value })}
        />
      ) : null}
      <Button
        ref={exportButton}
        variant="outline"
        className={cn("shadow-card gap-1.5 px-3", wide ? "h-9" : "h-10")}
        onClick={() => setExporting(true)}
      >
        <Download aria-hidden="true" />
        {t("gradebook.page.export")}
      </Button>
    </div>
  );

  return (
    <Frame description={gradebookSub(data, t, locale)} actions={tools} wide={wide}>
      <ClassPicker data={data} wide={wide} onChange={(id) => onChange({ class: id })} />
      {data.columns.length === 0 ? (
        <NoWork classId={data.class.id} term={termName(data, t)} />
      ) : (
        <>
          <GradebookTable data={data} highlight={student} />
          <GradeLegend />
        </>
      )}
      <ExportGradebookDialog
        open={exporting}
        classId={data.class.id}
        termId={data.term?.id ?? null}
        allTerms={data.term === null}
        onOpenChange={setExporting}
        returnFocus={exportButton}
      />
    </Frame>
  );
}

/**
 * GradebookPage is `/teacher/gradebook?class=&term=&page=&student=` (T-R9.7):
 * one class's weighted grades for one term, from the deck's Gradebook and
 * the proposal "R9 Gradebook Screen". The heading carries the term's
 * sentence, the term menu and Export; the classes are tabs, or a select from
 * the sixth class and below 768px; then the table and the legend. `?student=`
 * without `?page=` first finds the page that holds the student's row, which
 * the table tints. The gradebook is read again on focus and after a weight
 * changes, never on a timer. Its states are the deck's: a skeleton, no
 * classes (with New class), no work in the term (with Assign test), and a
 * failure with Retry.
 */
export default function GradebookPage() {
  const wide = useMediaQuery("(min-width: 768px)");
  const [params, setParams] = useSearchParams();
  const classId = params.get("class");
  const term = params.get("term");
  const allTerms = term === ALL_TERMS;
  const termId = allTerms ? null : term;
  const student = params.get("student");
  const locating = student !== null && params.get("page") === null;
  const located = useQuery({
    queryKey: [GRADEBOOK_QUERY_ROOT, "locate", { classId, termId, allTerms, student }],
    queryFn: ({ signal }) =>
      pageOfStudent({ classId, termId, allTerms }, student ?? "", signal),
    enabled: locating,
    staleTime: Infinity,
  });
  const gradebook = useQuery({
    ...gradebookQuery({
      classId,
      termId,
      allTerms,
      page: parsePage(params.get("page")),
    }),
    enabled: !locating || (located.isFetched && (located.data ?? 1) <= 1),
  });
  const target = locating ? located.data : undefined;

  useEffect(() => {
    if (target == null || target <= 1) return;
    setParams(
      (current) => {
        const out = new URLSearchParams(current);
        out.set("page", String(target));
        return out;
      },
      { replace: true },
    );
  }, [target, setParams]);

  const change: Change = (next) =>
    setParams(
      (current) => {
        const out = new URLSearchParams(current);
        out.delete("page");
        out.delete("student");
        for (const [key, value] of Object.entries(next)) {
          if (value === null) out.delete(key);
          else out.set(key, value);
        }
        return out;
      },
      { replace: true },
    );

  const data = gradebook.data;
  if (data === undefined)
    return (
      <Frame>
        {gradebook.isError ? (
          <GradebookFailed onRetry={() => void gradebook.refetch()} />
        ) : (
          <GradebookLoading wide={wide} />
        )}
      </Frame>
    );
  if (data.class === null)
    return (
      <Frame>
        <NoClasses />
      </Frame>
    );
  return (
    <GradebookView
      data={{ ...data, class: data.class }}
      student={student}
      wide={wide}
      onChange={change}
    />
  );
}
