import { useTranslation } from "react-i18next";
import { Headphones } from "lucide-react";
import type { AssignmentDraft } from "@/features/assignments/draft";
import { useListeningOverrun } from "@/features/assignments/listening";

/**
 * ListeningOverrun warns that the test's recordings outlast the time limit,
 * so no student can hear them all, and draws nothing when they fit. It never
 * keeps the test from being assigned (T-V11.8). It is made of spans because a
 * settings row holds its control in one.
 */
export function ListeningOverrun({ draft }: Readonly<{ draft: AssignmentDraft }>) {
  const { t } = useTranslation();
  const listening = useListeningOverrun(draft);
  return (
    <span role="status" className="block empty:hidden">
      {listening !== null && (
        <span className="bg-warning-soft text-warning-ink flex gap-2.5 rounded-xl px-4 py-3.5 text-sm leading-normal">
          <Headphones aria-hidden="true" className="mt-px size-4 flex-none" />
          <span>
            {t("assignments.wizard.listeningOverrun", {
              listening: t("assignments.wizard.minutes", { count: listening }),
              limit: t("assignments.wizard.minutes", { count: draft.durationMinutes }),
            })}
          </span>
        </span>
      )}
    </span>
  );
}
