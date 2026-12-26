import type { QueryClient } from "@tanstack/react-query";
import { authStore, useAuthStore, type ActorLease } from "@/stores/auth";
import { useAppState } from "@/stores/appState";
import { clearAuthoringDrafts } from "@/lib/drafts/store";
import { clearAnswerDrafts, dropOldDrafts } from "@/features/take-test/draft";
import {
  clearGroupPlayDrafts,
  dropEndedGroupPlays,
} from "@/features/take-test/groupPlaybackDraft";
import { clearHeldSessions } from "@/features/take-test/heldSession";
import { clearDrafts as clearMessageDrafts } from "@/features/messages/drafts";
import {
  finishTransition,
  isTransitionCurrent,
  setTransitionPhase,
  waitForTransition,
  type AccountTransition,
} from "@/lib/api/authTransition";

let recover: (() => Promise<void>) | null = null;

/** forgetInMemory drops what this tab holds of the account, and the "sign in again" card with it. */
function forgetInMemory(client: QueryClient) {
  void client.cancelQueries();
  client.clear();
  clearHeldSessions();
  clearMessageDrafts();
  if (useAppState.getState().overlay.kind === "expired")
    useAppState.getState().closeOverlay();
}

/**
 * forgetUnsent drops what `userId` wrote in this browser and the server does
 * not have. What other students left stays for them: on a computer a class
 * shares, the one who signs out cannot know of it.
 */
function forgetUnsent(userId: string) {
  clearAnswerDrafts(userId);
  clearGroupPlayDrafts(userId);
}

/**
 * followSignOut signs this tab out after `userId` has signed out in another
 * one, and says whether it did: a tab that holds nobody, or somebody else, is
 * left alone. The tab the user pressed in has cleared what the tabs share. This
 * one takes away what it may have written for that user since, because the word
 * can reach a sleeping tab late.
 */
export function followSignOut(userId: string, client: QueryClient): boolean {
  if (useAuthStore.getState().user?.id !== userId) return false;
  useAuthStore.getState().signOut();
  forgetInMemory(client);
  forgetUnsent(userId);
  return true;
}

/** beginAccountDeparture invalidates mounted account data and retains cleanup under its original admission owner. */
export function beginAccountDeparture(
  ticket: AccountTransition,
  client: QueryClient,
  signedOut: boolean,
  completed?: (actor: ActorLease, interested: boolean) => Promise<void>,
) {
  const leaving = useAuthStore.getState().user?.id;
  if (signedOut) useAuthStore.getState().signOut();
  else useAuthStore.getState().clearSession();
  const actor = authStore.captureActor();
  forgetInMemory(client);
  if (leaving !== undefined) forgetUnsent(leaving);
  dropOldDrafts();
  dropEndedGroupPlays();
  let cleanup: Promise<void> | null = null;
  const retry = () => {
    if (!authStore.isCurrent(actor)) return Promise.resolve();
    recover = null;
    ticket.interested = true;
    return waitForTransition(ticket, clean(true));
  };
  const clean = (recovery = false): Promise<void> => {
    if (cleanup) return cleanup;
    setTransitionPhase(ticket, "cleanup");
    cleanup = clearAuthoringDrafts().then(
      async () => {
        if (recover === retry) recover = null;
        const interested = isTransitionCurrent(ticket) && authStore.isCurrent(actor);
        if (completed || recovery || !interested) finishTransition(ticket);
        else setTransitionPhase(ticket, "account");
        await completed?.(actor, interested);
      },
      (error: unknown) => {
        cleanup = null;
        recover = retry;
        throw error;
      },
    );
    return cleanup;
  };
  return { actor, clean };
}

/** checkAccountDeparture retries only naturally failed cleanup without replaying discarded credentials. */
export function checkAccountDeparture() {
  return recover?.() ?? Promise.resolve();
}

/** accountDepartureNeedsRetry distinguishes naturally failed cleanup from an active owned operation. */
export function accountDepartureNeedsRetry() {
  return recover !== null;
}
