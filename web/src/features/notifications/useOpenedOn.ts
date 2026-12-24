import { useQuery } from "@tanstack/react-query";
import { getNotificationPreferences, notificationKeys } from "./api";

/** useOpenedOn reports whether the caller's "New tests and changes" switch is on, which governs the notice that a test opened; it is false while the switches are unread, when they cannot be read, and when the switch is off. */
export function useOpenedOn(): boolean {
  const { data } = useQuery({
    queryKey: notificationKeys.preferences,
    queryFn: ({ signal }) => getNotificationPreferences(signal),
    select: (rows) => rows.find((row) => row.event === "assignment.opened")?.inApp,
  });
  return data === true;
}
