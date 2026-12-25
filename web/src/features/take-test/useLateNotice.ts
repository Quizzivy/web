import { useCallback, useEffect, useEffectEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { placesOf } from "@/lib/ranges";
import { leaveToast, notify } from "@/lib/toast";
import { missedLines, NOTHING_MISSED } from "./missed";
import type { AttemptSession } from "./api";
import { isWell, sendOverdueDrafts, type DraftFate } from "./strandedDraft";

const READ_MS = 12_000;

/**
 * useLateNotice returns the call that tells the student that answers this
 * browser kept do not count, or may not: they have now reached their teacher,
 * too late, were not kept at all, or were left behind when the student went on
 * with the paper somewhere else. For a paper that is over it offers a way to
 * it, and reads its result and the student's lists again, since handing the
 * answers over closes the attempt.
 */
export function useLateNotice(): (attemptId: string, fate: DraftFate) => void {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useCallback(
    (attemptId, fate) => {
      if (isWell(fate)) return;
      const { late, lost, replaced } = fate;
      const over = late.length + lost.length > 0;
      const lines: string[] = [];
      if (late.length > 0)
        lines.push(t("takeTest.overdue.sent", { count: late.length }));
      if (lost.length > 0)
        lines.push(t("takeTest.overdue.unsaved", { count: lost.length }));
      if (replaced.length > 0)
        lines.push(t("takeTest.overdue.replaced", { count: replaced.length }));
      notify.warning(lines.join(" "), {
        id: `late-answers-${attemptId}`,
        duration: READ_MS,
        ...(over && {
          action: {
            label: t("takeTest.overdue.view"),
            onClick: () => {
              leaveToast();
              void navigate(`/attempts/${attemptId}/result`);
            },
          },
        }),
      });
      void queryClient.invalidateQueries({ queryKey: ["my-assignments"] });
      void queryClient.invalidateQueries({ queryKey: ["attempt-result", attemptId] });
    },
    [t, navigate, queryClient],
  );
}

/**
 * useLeftBehindNotice returns the call that tells the student of a paper that
 * opens to be written on which answers an earlier session left in this browser,
 * by question number, while they can still be checked.
 */
export function useLeftBehindNotice(): (
  session: AttemptSession,
  fate: DraftFate,
) => void {
  const { t } = useTranslation();
  return useCallback(
    ({ attempt, questions }, { replaced }) => {
      if (replaced.length === 0) return;
      const missed = { ...NOTHING_MISSED, replaced: placesOf(questions, replaced) };
      notify.warning(missedLines(missed, t).join(" "), {
        id: `late-answers-${attempt.id}`,
        duration: READ_MS,
      });
    },
    [t],
  );
}

/**
 * useOverdueDrafts hands over the answers this browser still holds of attempts
 * whose time is up, when the student's console opens and whenever the device is
 * back online, and tells the student about those that do not count, or may not.
 */
export function useOverdueDrafts(): void {
  const tell = useLateNotice();
  const send = useEffectEvent(async () => {
    for (const { attemptId, fate } of await sendOverdueDrafts()) tell(attemptId, fate);
  });
  useEffect(() => {
    const run = () => void send();
    run();
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, []);
}
