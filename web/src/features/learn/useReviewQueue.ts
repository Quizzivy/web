import { useEffect, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { authStore } from "@/stores/auth";
import { LEARN_QUERY_ROOT, sendReview } from "./api";
import { createReviewQueue, type ReviewQueue } from "./reviewQueue";

/**
 * useReviewQueue is the session's queue with its state. It sends the held
 * grade when the page is hidden or left, and goes on sending after the
 * student moves to another page of the app; each grade saved marks what Learn
 * has read as stale.
 */
export function useReviewQueue() {
  const client = useQueryClient();
  const [queue] = useState<ReviewQueue>(() => {
    const { userId } = authStore.captureActor();
    return createReviewQueue({
      send: sendReview,
      saved: () => void client.invalidateQueries({ queryKey: [LEARN_QUERY_ROOT] }),
      ours: () => authStore.captureActor().userId === userId,
    });
  });
  const state = useSyncExternalStore(queue.subscribe, queue.state);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") queue.release();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", queue.flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", queue.flush);
      queue.release();
    };
  }, [queue]);

  return { queue, state };
}
