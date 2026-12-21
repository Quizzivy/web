import { cn } from "@/lib/utils";

const ACTION =
  "to-bg after:bg-bg sticky bottom-0 flex flex-col gap-2 bg-linear-to-b from-transparent to-30% pt-3 pb-1 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:content-['']";

/**
 * stickyAction holds a student page's one action at the bottom of the screen,
 * the page fading out under it: before a test, and under a lesson. `wide` is
 * the shell from 768px, whose page has more room below.
 */
export function stickyAction(wide: boolean): string {
  return cn(ACTION, wide ? "after:h-12" : "after:h-7");
}
