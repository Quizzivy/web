import { Link } from "react-router";
import { ArrowLeft, SearchX } from "lucide-react";
import { EmptyState } from "@/components/shared/ListState";
import { Button } from "@/components/ui/button";

/**
 * Gone is what a page shows for something that is not there, or is not this
 * reader's to see, which the API answers alike: what was not found, why that
 * can be, and one way back, to the list it would be in. It offers no retry,
 * because asking again cannot find it. Its title is the page's own, unless
 * the page keeps a heading above it (`level` 2).
 */
export function Gone({
  title,
  hint,
  to,
  level = 1,
  children,
}: Readonly<{
  title: string;
  hint: string;
  /** The list to go back to, which `children` names. */
  to: string;
  level?: 1 | 2;
  children: string;
}>) {
  return (
    <div className="in-[.student-surface]:mx-auto in-[.student-surface]:w-full in-[.student-surface]:max-w-205">
      <EmptyState
        icon={SearchX}
        level={level}
        hint={hint}
        action={
          <Button asChild variant="outline" className="h-9 max-[767px]:h-10">
            <Link to={to}>
              <ArrowLeft aria-hidden="true" />
              {children}
            </Link>
          </Button>
        }
      >
        {title}
      </EmptyState>
    </div>
  );
}
