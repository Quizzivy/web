import { useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useMatches } from "react-router";
import {
  ArrowLeft,
  BookOpen,
  ChartColumn,
  CircleUser,
  House,
  MessageSquare,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { registerSkeleton } from "@/app/boot/handoff";
import { modules } from "@/app/modules";
import { BrandMark } from "@/components/shared/Brand";
import { Badge } from "@/components/ui/badge";
import { AccountMenu } from "@/features/auth/AccountMenu";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { useNotificationSummary } from "@/features/notifications/useNotificationSummary";
import { useDueSoonCount } from "@/features/assignments/dueSoon";
import { useOverdueDrafts } from "@/features/take-test/useLateNotice";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";
import type { DetailShell } from "@/layouts/detailShell";
import { NavigationLine } from "@/layouts/NavigationLine";
import { useNextPath } from "@/layouts/useNextPath";
import { StudentSkeleton } from "@/layouts/StudentSkeleton";
import { usePageScroll } from "@/layouts/usePageScroll";

registerSkeleton("student", () => <StudentSkeleton />);

/**
 * StudentDetail is what a detail route under StudentLayout declares as
 * `handle.detail`: the title its phone header shows and the path its back
 * arrow goes to.
 */
export interface StudentDetail {
  titleKey: string;
  back: string;
}

interface Destination {
  to: string;
  label: string;
  icon: LucideIcon;
  count?: number;
}

/**
 * StudentLayout is the student console's shell, as the design deck draws it.
 * From 768px it is a 60px top bar with the destinations beside the logo;
 * below that the destinations move to a bottom tab bar, and a detail route
 * swaps the logo for a back arrow and its title and hides the tab bar. One
 * outlet serves both, so a page keeps its state when the width crosses 768.
 * `<main>` is the scroller and the containing block of everything positioned
 * in the page, so nothing in it extends the document. A page that is opened
 * starts at the top, and one that Back returns to where it was left
 * (`usePageScroll`). The browser tab is named after the page, as the phone
 * header is.
 * A destination is lit on its own pages too, as Learn is on a course, a
 * lesson and the flashcards; Home is lit only on itself. It is lit as soon as
 * it is pressed, and a thin line runs under the bar while the page's code is
 * on its way (`NavigationLine`).
 * A destination whose module has not shipped is absent (`app/modules`), and
 * so are the bell while notifications are off and the Messages button while
 * messages are; both read `/me/summary`, which is polled while either is on.
 * Answers of an attempt whose time ran out while the device was offline are
 * handed over from here (`useOverdueDrafts`).
 */
export default function StudentLayout() {
  const { t } = useTranslation();
  const wide = useMediaQuery("(min-width: 768px)");
  const matches = useMatches();
  const { pathname } = useLocation();
  const next = useNextPath();
  const route = matches.at(-1)?.id;
  const detail = detailOf(matches);
  const dueSoon = useDueSoonCount();
  const { unread, unreadMessages } = useNotificationSummary(
    "student",
    modules.notifications || modules.messages,
  );
  const [own, setTitle] = useState<string | null>(null);
  const [ownBack, setBack] = useState<string | null>(null);
  const context = useMemo(() => ({ setTitle, setBack }) satisfies DetailShell, []);
  const main = useRef<HTMLElement>(null);

  usePageScroll(main, route);
  useOverdueDrafts();

  const destinations: Destination[] = [
    { to: "/", label: t("student.shell.home"), icon: House, count: dueSoon },
    { to: "/classes", label: t("student.classesNav"), icon: Users },
    ...(modules.learn
      ? [{ to: "/learn", label: t("student.shell.learn"), icon: BookOpen }]
      : []),
    ...(modules.grades
      ? [{ to: "/grades", label: t("student.shell.grades"), icon: ChartColumn }]
      : []),
  ];
  const tabs: Destination[] = [
    ...destinations,
    { to: "/settings", label: t("student.shell.me"), icon: CircleUser },
  ];
  const phoneDetail = !wide && detail !== null;
  useDocumentTitle(
    detail === null
      ? destinations.find(({ to }) => to === pathname)?.label
      : (own ?? t(detail.titleKey)),
  );

  return (
    <div className="bg-bg text-fg @container/student flex h-svh flex-col overflow-hidden">
      <header
        className={cn(
          "bg-bg flex h-15 flex-none items-center gap-3.5 border-b",
          wide ? "px-6" : "px-3.5",
        )}
      >
        {phoneDetail ? (
          <>
            <Link
              to={ownBack ?? detail.back}
              aria-label={t("common.back")}
              className="hover:bg-hover -ml-1.5 grid size-9 flex-none place-items-center rounded-md"
            >
              <ArrowLeft className="size-4.5" aria-hidden="true" />
            </Link>
            <p className="text-md min-w-0 truncate font-semibold">
              {own ?? t(detail.titleKey)}
            </p>
          </>
        ) : (
          <Link to="/" aria-label={t("student.shell.homeLink")} className="flex-none">
            <BrandMark height={24} wordmark="header" theme="auto" />
          </Link>
        )}
        {wide && (
          <nav
            aria-label={t("nav.mainNavigation")}
            className="ml-3.5 flex items-center gap-0.5"
          >
            {destinations.map((destination) => (
              <Link
                key={destination.to}
                to={destination.to}
                aria-current={isAt(next, destination.to) ? "page" : undefined}
                className="hover:bg-hover hover:text-fg text-muted-fg aria-[current=page]:bg-hover aria-[current=page]:text-fg flex h-9 items-center gap-[0.4375rem] rounded-md px-3 text-base whitespace-nowrap aria-[current=page]:font-medium"
              >
                <destination.icon className="size-4" aria-hidden="true" />
                {destination.label}
                <DueSoon count={destination.count} placement="nav" />
              </Link>
            ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-1">
          {modules.messages ? <MessagesButton unread={unreadMessages} /> : null}
          {modules.notifications ? (
            <NotificationBell audience="student" unread={unread} />
          ) : null}
          <AccountMenu settingsTo="/settings" />
        </div>
      </header>
      <NavigationLine page={tabs.find(({ to }) => to === next)?.label} />
      <main
        ref={main}
        tabIndex={-1}
        className={cn(
          "student-surface relative min-h-0 w-full min-w-0 flex-1 overflow-y-auto outline-none!",
          wide ? "px-6 pt-8 pb-12" : "px-4 pt-4.5 pb-7",
        )}
      >
        <Outlet context={context} />
      </main>
      {!wide && detail === null && (
        <nav
          aria-label={t("nav.mainNavigation")}
          data-slot="student-tabs"
          className="bg-bg grid flex-none border-t px-1 pt-1 pb-2"
          style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
        >
          {tabs.map((tab) => (
            <Link
              key={tab.to}
              to={tab.to}
              aria-current={isAt(next, tab.to) ? "page" : undefined}
              className="group text-2xs text-muted-fg aria-[current=page]:text-fg flex h-13 flex-col items-center justify-center gap-0.5 font-medium aria-[current=page]:font-semibold"
            >
              <span className="group-aria-[current=page]:bg-brand-soft relative grid h-7 w-12 place-items-center rounded-full">
                <tab.icon className="size-[1.1875rem]" aria-hidden="true" />
                <DueSoon count={tab.count} placement="tab" />
              </span>
              {tab.label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

/** isAt says whether `path` is the destination `to` or a page beneath it. */
function isAt(path: string, to: string): boolean {
  return path === to || (to !== "/" && path.startsWith(`${to}/`));
}

/**
 * MessagesButton opens Messages from the top bar (T-R7.21), lit while
 * Messages is open, with the lime count of unread messages from
 * `/me/summary`.
 */
function MessagesButton({ unread }: Readonly<{ unread: number }>) {
  const { t } = useTranslation();
  return (
    <NavLink
      to="/messages"
      aria-label={
        unread > 0 ? t("messages.labelUnread", { count: unread }) : t("messages.title")
      }
      className={({ isActive }) =>
        cn(
          "hover:bg-hover relative grid size-9 flex-none place-items-center rounded-md",
          isActive && "bg-hover",
        )
      }
    >
      <MessageSquare aria-hidden="true" className="size-4.5" />
      {unread > 0 ? (
        <Badge
          variant="count-brand"
          aria-hidden="true"
          data-slot="messages-count"
          className="absolute top-0.5 right-0.5"
        >
          {unread > 99 ? "99+" : unread}
        </Badge>
      ) : null}
    </NavLink>
  );
}

function DueSoon({
  count,
  placement,
}: Readonly<{ count: number | undefined; placement: "nav" | "tab" }>) {
  const { t } = useTranslation();
  if (!count) return null;
  return (
    <span
      className={cn(
        "bg-brand text-brand-fg inline-flex items-center justify-center rounded-full",
        placement === "nav"
          ? "text-2xs h-4.5 min-w-4.5 px-[0.3125rem] leading-none font-semibold"
          : "absolute -top-0.5 right-1.5 h-4 min-w-4 px-1 text-[0.625rem] leading-none font-bold",
      )}
    >
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">{t("student.shell.dueSoon", { count })}</span>
    </span>
  );
}

function detailOf(matches: ReturnType<typeof useMatches>): StudentDetail | null {
  for (const match of [...matches].reverse()) {
    const handle = match.handle;
    if (typeof handle === "object" && handle !== null && "detail" in handle) {
      return handle.detail as StudentDetail;
    }
  }
  return null;
}
