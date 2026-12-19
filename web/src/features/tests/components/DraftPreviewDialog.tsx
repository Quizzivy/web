import { useTranslation } from "react-i18next";
import { PaperPreview } from "@/features/tests/components/PaperPreview";
import { PreviewFrameMessage } from "@/features/tests/components/StudentPreviewPane";
import type { AdminQuestion } from "@/features/question-bank/api";
import type { components } from "@/lib/api/schema";
import type { StoredGroup } from "@/features/question-groups/api";
import { asStudent, groupPreview } from "@/features/question-groups/preview";
import type { OutlineSection } from "../outline";
import { unitsOf } from "../outlineUnits";
import { PreviewWindow } from "./PreviewWindow";

type StudentSection = components["schemas"]["StudentSection"];

/**
 * DraftPreviewDialog is the builder's "Student preview" for a draft: a
 * `PreviewWindow` that holds the outline's questions in the shape a student
 * receives, with the key stripped, on the take-test engine's preview, where
 * they can be answered until it closes. It writes nothing; the builder saves
 * what is pending before it opens it.
 */
export function DraftPreviewDialog({
  open,
  title,
  questions,
  sections,
  groups = [],
  onOpenChange,
}: Readonly<{
  open: boolean;
  title: string;
  questions: { sectionId: string; question: AdminQuestion }[];
  sections?: OutlineSection[];
  groups?: StoredGroup[];
  onOpenChange: (open: boolean) => void;
}>) {
  return (
    <PreviewWindow open={open} title={title} onOpenChange={onOpenChange}>
      <DraftPaper
        title={title}
        questions={questions}
        sections={sections}
        groups={groups}
      />
    </PreviewWindow>
  );
}

function DraftPaper({
  title,
  questions,
  sections,
  groups,
}: Readonly<{
  title: string;
  questions: { sectionId: string; question: AdminQuestion }[];
  sections: OutlineSection[] | undefined;
  groups: StoredGroup[];
}>) {
  const { t } = useTranslation();
  const standalone = new Map(
    questions.map(({ sectionId, question }) => [
      question.id,
      asStudent(sectionId, question),
    ]),
  );
  const contexts = new Map(
    groups.map((group) => [
      group.bundle.group.id,
      groupPreview(group.bundle, group.assets),
    ]),
  );
  const outline = (sections ?? []).map((section, at) => ({
    section,
    id: section.id ?? `draft-section-${at}`,
  }));
  const displayed = sections
    ? outline.flatMap(({ section, id }) =>
        unitsOf(section).flatMap((unit) => {
          if (unit.kind === "group")
            return (
              contexts.get(unit.id)?.questions.map((question) => ({
                ...question,
                sectionId: id,
              })) ?? []
            );
          const question = standalone.get(unit.id);
          return question ? [{ ...question, sectionId: id }] : [];
        }),
      )
    : [...standalone.values()];
  const shared = outline.flatMap(({ section, id }) =>
    unitsOf(section).flatMap((unit) =>
      unit.kind === "group"
        ? (contexts
            .get(unit.id)
            ?.groups.map((group) => ({ ...group, sectionId: id })) ?? [])
        : [],
    ),
  );
  const papered: StudentSection[] = outline.map(({ section, id }) => ({
    id,
    title: section.title,
    instructions: section.instructions,
  }));
  if (displayed.length === 0)
    return (
      <PreviewFrameMessage>
        <p className="text-muted-fg text-sm">{t("builder.previewEmpty")}</p>
      </PreviewFrameMessage>
    );
  return (
    <PaperPreview
      title={title}
      questions={displayed}
      sections={papered}
      groups={shared}
    />
  );
}
