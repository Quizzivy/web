import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useAuthStore } from "@/stores/auth";
import type { NotificationEvent } from "../api";
import { STUDENT_EVENTS } from "../kinds";
import { withPreference } from "../preferences";
import { useNotificationPreferences } from "../useNotificationPreferences";

const COPY: Record<(typeof STUDENT_EVENTS)[number], { title: string; hint: string }> = {
  "assignment.opened": {
    title: "notifications.settings.opened",
    hint: "notifications.settings.openedHint",
  },
  "assignment.due_soon": {
    title: "notifications.settings.dueSoon",
    hint: "notifications.settings.dueSoonHint",
  },
  "result.ready": {
    title: "notifications.settings.resultReady",
    hint: "notifications.settings.resultReadyHint",
  },
  "session.changed": {
    title: "notifications.settings.session",
    hint: "notifications.settings.sessionHint",
  },
  "message.received": {
    title: "notifications.settings.messages",
    hint: "notifications.settings.messagesHint",
  },
  "practice.reminder": {
    title: "notifications.settings.practice",
    hint: "notifications.settings.practiceHint",
  },
};

/**
 * StudentNotificationsSection is the Notifications card of the student's
 * Settings: "New tests and changes", "Test due soon", "Result ready", "Class
 * sessions", "Messages from teachers" and "Daily practice reminder", each
 * switch turning its event on or off in the app and by email at once (DG-82),
 * which the sentence under the card says, with the student's address and the
 * three emails a day they may get. Nothing is ever emailed for the reminder,
 * and Class sessions stops the email alone: their hints say so. A switch saves as it moves and shows the new value while the
 * save is out, keeping focus and taking no other change until it answers; a
 * failed save puts the saved value back and says so.
 */
export function StudentNotificationsSection() {
  const { t } = useTranslation();
  const prefix = useId();
  const email = useAuthStore((state) => state.user?.email);
  const { query, save } = useNotificationPreferences();
  const rows = save.isPending ? save.variables : query.data;

  const change = (event: NotificationEvent, on: boolean) => {
    if (rows === undefined || save.isPending) return;
    save.mutate(withPreference(rows, event, { inApp: on, email: on }));
  };

  return (
    <>
      <section
        aria-label={t("student.settings.sections.notifications")}
        aria-describedby={email ? `${prefix}-channels` : undefined}
        className="bg-card shadow-card overflow-hidden rounded-xl border"
      >
        {query.isPending ? (
          <div
            role="status"
            aria-label={t("common.loading")}
            className="flex flex-col gap-3 p-4"
          >
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : null}
        {query.isError ? (
          <div role="alert" className="flex flex-col items-start gap-2 p-4">
            <p className="text-sm">{t("notifications.settings.loadFailed")}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void query.refetch()}
            >
              {t("common.retry")}
            </Button>
          </div>
        ) : null}
        {rows === undefined
          ? null
          : STUDENT_EVENTS.map((event) => {
              const row = rows.find((candidate) => candidate.event === event);
              const id = `${prefix}-${event}`;
              return (
                <div
                  key={event}
                  className="flex items-center gap-3.5 border-t px-4 py-3.5 first:border-t-0"
                >
                  <span className="min-w-0 flex-1">
                    <span
                      id={id}
                      className="block text-base leading-normal font-medium"
                    >
                      {t(COPY[event].title)}
                    </span>
                    <span
                      id={`${id}-hint`}
                      className="text-muted-fg text-meta block leading-normal"
                    >
                      {t(COPY[event].hint)}
                    </span>
                  </span>
                  <Switch
                    size="lg"
                    checked={row?.inApp ?? false}
                    aria-labelledby={id}
                    aria-describedby={`${id}-hint`}
                    disabled={row === undefined}
                    aria-disabled={save.isPending || undefined}
                    className="aria-disabled:cursor-not-allowed"
                    onCheckedChange={(on) => change(event, on)}
                  />
                </div>
              );
            })}
        {save.isError ? (
          <p role="alert" className="text-danger-ink border-t px-4 py-2.5 text-sm">
            {t("notifications.settings.saveFailed")}
          </p>
        ) : null}
      </section>
      {email ? (
        <p id={`${prefix}-channels`} className="text-muted-fg text-meta mt-2 px-1">
          {t("notifications.settings.bothChannels", { email })}
        </p>
      ) : null}
    </>
  );
}
