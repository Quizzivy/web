import { cn } from "@/lib/utils";

function reveal(node: HTMLElement | null) {
  node?.scrollIntoView({ block: "nearest" });
}

/** LandingLine marks where what is held would land. With `follow` it scrolls itself into view, for a move by keyboard. */
export function LandingLine({
  follow,
  className,
}: Readonly<{ follow: boolean; className?: string }>) {
  return (
    <div
      ref={follow ? reveal : undefined}
      aria-hidden="true"
      data-landing=""
      className={cn(
        "bg-brand pointer-events-none h-0.5 scroll-my-24 rounded-[2px]",
        className,
      )}
    />
  );
}
