import { useCallback, useEffect, useEffectEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { leaveToast, notify } from "@/lib/toast";
import { sendOverdueDrafts } from "./strandedDraft";

const READ_MS = 12_000;

/**
 * useLateNotice returns the call that tells the student that answers this
 * browser kept have now reached their teacher, too late to count, with a way
 * to the paper, which names them. The student's lists are read again, since
 * handing them over closes the attempt.
 */
export function useLateNotice(): (attemptId: string, count: number) => void {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useCallback(
    (attemptId, count) => {
      if (count === 0) return;
      notify.warning(t("takeTest.missed.sent", { count }), {
        id: `late-answers-${attemptId}`,
        duration: READ_MS,
        action: {
          label: t("takeTest.viewSubmitted"),
          onClick: () => {
            leaveToast();
            void navigate(`/attempts/${attemptId}/result`);
          },
        },
      });
      void queryClient.invalidateQueries({ queryKey: ["my-assignments"] });
    },
    [t, navigate, queryClient],
  );
}

/**
 * useOverdueDrafts hands over the answers this browser still holds of attempts
 * whose time is up, when the student's console opens and whenever the device is
 * back online, and tells the student about those that were kept.
 */
export function useOverdueDrafts(): void {
  const tell = useLateNotice();
  const send = useEffectEvent(async () => {
    for (const { attemptId, questionIds } of await sendOverdueDrafts())
      tell(attemptId, questionIds.length);
  });
  useEffect(() => {
    const run = () => void send();
    run();
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, []);
}
