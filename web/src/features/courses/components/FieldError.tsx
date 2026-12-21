import { CircleAlert } from "lucide-react";

/** FieldError is the line under a field that keeps the lesson from being saved or published. */
export function FieldError({
  id,
  children,
}: Readonly<{ id: string; children: string }>) {
  return (
    <p
      id={id}
      role="alert"
      className="text-danger-ink text-meta flex items-start gap-2"
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 flex-none" />
      <span className="min-w-0 text-pretty">{children}</span>
    </p>
  );
}
