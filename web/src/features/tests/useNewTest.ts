import { useCallback, useEffect, useRef } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useLocation } from "react-router";
import { useAuthStore } from "@/stores/auth";
import { archiveTest, deleteTest, type Test } from "./api";

const LISTS = ["teacher-tests"];

interface NewTestState {
  newTest: string;
}

/** newTestState is the history state "New test" opens the builder with: the test as it was made. */
export function newTestState(test: Test): NewTestState {
  return { newTest: test.updatedAt };
}

/** asMade says whether nothing of a test has changed since this visit made it. */
function asMade(state: unknown, test: Test): boolean {
  return (
    (state as Partial<NewTestState> | null)?.newTest === test.updatedAt &&
    test.status === "draft" &&
    test.sections.length === 0 &&
    test.sharedWith === 0
  );
}

/**
 * useNewTest deletes a test nobody wrote in: one "New test" made, still as it
 * was made when its teacher leaves the builder for another page (T-R11.19).
 * `keep` is for the first thing the teacher does to it, and `leaveFor` for
 * the address a navigation goes to: a page of the same test keeps it, and so
 * does the end of the session. The delete asks nothing and says nothing; when
 * it fails the test simply stays in the list. The archive a delete needs
 * carries the time the test was made, so a change from elsewhere stops it.
 */
export function useNewTest(test: Test) {
  const client = useQueryClient();
  const untouched = asMade(useLocation().state, test);
  const kept = useRef(false);
  const next = useRef<string | null>(null);
  const latest = useRef({ test, untouched });
  const discarding = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    latest.current = { test, untouched };
  }, [test, untouched]);

  useEffect(() => {
    // A remount of the same page is no departure.
    if (discarding.current !== null) clearTimeout(discarding.current);
    discarding.current = null;
    return () => {
      const { test: made, untouched: empty } = latest.current;
      const to = next.current;
      if (!empty || kept.current || to === null) return;
      if (to.startsWith(`/teacher/tests/${made.id}`)) return;
      discarding.current = setTimeout(() => void discard(client, made), 0);
    };
  }, [client]);

  const keep = useCallback(() => {
    kept.current = true;
  }, []);
  const leaveFor = useCallback((pathname: string) => {
    next.current = pathname;
  }, []);
  return { keep, leaveFor };
}

async function discard(client: QueryClient, test: Test) {
  if (useAuthStore.getState().accessToken === null) return;
  client.setQueriesData<unknown>({ queryKey: LISTS }, (list: unknown) =>
    without(list, test.id),
  );
  try {
    await archiveTest(test);
    await deleteTest(test.id);
    client.removeQueries({ queryKey: ["teacher-test", test.id] });
  } catch {
    // It stays, and the list read below shows it.
  }
  await client.invalidateQueries({ queryKey: LISTS });
}

/** without takes a test out of a cached page of tests; any other shape is left alone. */
function without(list: unknown, id: string): unknown {
  const items = (list as { items?: unknown } | undefined)?.items;
  if (!Array.isArray(items)) return list;
  return {
    ...(list as object),
    items: items.filter((item: { id?: unknown }) => item.id !== id),
  };
}
