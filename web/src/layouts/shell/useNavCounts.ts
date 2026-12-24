import { useQuery } from "@tanstack/react-query";
import { MISSED_MS, missedRegistersQuery } from "@/features/attendance/api";
import { useCan, useWorkspace } from "@/features/auth/permissions";
import { getTeacherSummary } from "@/features/dashboard/api";
import { dashboardKeys } from "@/features/dashboard/keys";
import { useIdlePolling, useRefetchOnResume } from "@/hooks/useIdlePolling";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";

/**
 * NavCounts preserves unavailable figures as null rather than claiming no
 * work; `unread` is the bell's count of unread notifications,
 * `unreadMessages` Messages' lime count and `sharedWithMe` the live grants
 * to the caller, Shared with me's muted count.
 */
export type NavCounts = {
  liveAssignments: number | null;
  toGrade: number | null;
  unread: number;
  unreadMessages: number;
  sharedWithMe: number;
};

const POLL_MS = 60_000;

/** useNavCounts reads compatible summary figures while the Teacher workspace is active and hides failed badges. */
export function useNavCounts(): NavCounts | null {
  const enabled = useWorkspace("teacher");
  const refetchInterval = useIdlePolling(POLL_MS, enabled);
  const query = useQuery({
    queryKey: dashboardKeys.summary,
    queryFn: ({ signal }) => getTeacherSummary(signal),
    enabled,
    staleTime: POLL_MS,
    refetchInterval,
    refetchIntervalInBackground: false,
  });
  useRefetchOnResume(query.refetch, enabled);
  if (!enabled || query.isError || query.data === undefined) return null;
  return {
    liveAssignments: query.data.liveAssignments,
    toGrade: query.data.answersToGrade,
    unread: query.data.unreadNotifications,
    unreadMessages: query.data.unreadMessages,
    sharedWithMe: query.data.sharedWithMe,
  };
}

/**
 * useMissedRegisters counts the past sessions with no register for the
 * sidebar's Attendance, once a minute as the other figures. It is null for a
 * teacher who takes no attendance, and while the figure is not there.
 */
export function useMissedRegisters(): number | null {
  const teaches = useWorkspace("teacher");
  const attends = useCan("teaching.attendance");
  const zone = useDisplayTimeZone();
  const enabled = teaches && attends;
  const refetchInterval = useIdlePolling(MISSED_MS, enabled);
  const query = useQuery({
    ...missedRegistersQuery(zone),
    enabled,
    refetchInterval,
    refetchIntervalInBackground: false,
  });
  useRefetchOnResume(query.refetch, enabled);
  if (!enabled || query.isError) return null;
  return query.data?.count ?? null;
}
