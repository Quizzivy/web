const NAME = "quizzivy.signed-out";
let channel: BroadcastChannel | null = null;

/**
 * open is the tab's one end of the channel: a tab never hears itself. The
 * channel reaches the tabs of one origin, as the session does: `my.` and
 * `portal.` each hold their own. A browser without it leaves the other tabs
 * to find out at their next request.
 */
function open(): BroadcastChannel | null {
  if (channel === null && typeof BroadcastChannel !== "undefined")
    channel = new BroadcastChannel(NAME);
  return channel;
}

/** announceSignOut tells the browser's other tabs that `userId` has signed out here. */
export function announceSignOut(userId: string): void {
  open()?.postMessage({ userId });
}

/** onSignOutElsewhere calls `listener` with the user who signed out in another tab, until the function it returns is called. */
export function onSignOutElsewhere(listener: (userId: string) => void): () => void {
  const from = open();
  if (from === null) return () => undefined;
  const hear = ({ data }: MessageEvent<{ userId?: unknown } | null>) => {
    if (typeof data?.userId === "string") listener(data.userId);
  };
  from.addEventListener("message", hear);
  return () => from.removeEventListener("message", hear);
}
