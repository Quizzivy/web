import { Link } from "react-router";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import {
  AtSign,
  ChevronRight,
  GraduationCap,
  HardDrive,
  KeyRound,
  MailWarning,
  MailX,
  Sparkles,
  UserX,
  type LucideIcon,
} from "lucide-react";
import { ADMIN_PATHS } from "@/app/adminPaths";
import { EmptyState } from "@/components/shared/ListState";
import { IconTile, type IconTileProps } from "@/components/shared/IconTile";
import { formatRelative } from "@/lib/i18n/datetime";
import { credits } from "@/features/ai/credits";
import type { Locale } from "@/lib/i18n";
import { useLocale } from "@/lib/i18n/useLocale";
import type { AdminAttention } from "../api";

type Row = Readonly<{
  icon: LucideIcon;
  tone: NonNullable<IconTileProps["tone"]>;
  to: string;
  title: string;
  hint: string;
}>;

const READINGS = [
  ["seatsPercent", "seats"],
  ["teachersPercent", "teachers"],
  ["storagePercent", "files"],
  ["mediaPercent", "media"],
  ["importsPercent", "imports"],
  ["databasePercent", "database"],
] as const;

function readings(attention: AdminAttention, t: TFunction): string {
  const detail = attention.detail ?? {};
  return READINGS.flatMap(([field, name]) => {
    const percent = detail[field];
    return percent === undefined
      ? []
      : [t(`adminOverview.attention.storage.${name}`, { percent })];
  }).join(", ");
}

const EMAIL_KINDS = ["invite", "password_reset", "data_export", "lead"] as const;

/** emailKind is the kind the copy names; one this page does not know reads as a notification, the kind of every other email. */
function emailKind(kind: string | undefined) {
  return EMAIL_KINDS.find((known) => known === kind) ?? "notification";
}

/** undeliveredTo is where the page shows whose address mail does not reach: its account, or the list of who gets the consultation requests. */
function undeliveredTo(userId: string | undefined): string {
  return userId === undefined
    ? `${ADMIN_PATHS.settings}/organization`
    : `${ADMIN_PATHS.users}?user=${userId}`;
}

/** rowOf is how the list draws one item; `null` for a kind that a newer server sends and this page does not know. */
function rowOf(item: AdminAttention, t: TFunction, locale: Locale): Row | null {
  const { count, detail } = item;
  switch (item.kind) {
    case "must_change_password":
      return {
        icon: KeyRound,
        tone: "warning",
        to: `${ADMIN_PATHS.users}?status=must_change_password`,
        title: t("adminOverview.attention.mustChangePassword", { count }),
        hint: t("adminOverview.attention.mustChangePasswordHint"),
      };
    case "never_signed_in":
      return {
        icon: UserX,
        tone: "neutral",
        to: `${ADMIN_PATHS.users}?status=never_signed_in`,
        title: t("adminOverview.attention.neverSignedIn", { count }),
        hint:
          detail?.oldestCreatedAt === undefined
            ? ""
            : t("adminOverview.attention.neverSignedInHint", {
                when: formatRelative(detail.oldestCreatedAt, locale),
              }),
      };
    case "disabled_teacher_classes":
      return {
        icon: GraduationCap,
        tone: "info",
        to: `${ADMIN_PATHS.classes}?teacher=disabled`,
        title: t("adminOverview.attention.disabledTeacher", { count }),
        hint: t("adminOverview.attention.disabledTeacherHint", {
          className: detail?.className ?? "",
          teacherName: detail?.teacherName ?? "",
        }),
      };
    case "storage":
      return {
        icon: HardDrive,
        tone: "neutral",
        to: `${ADMIN_PATHS.settings}/plan`,
        title: t("adminOverview.attention.storage.title", {
          readings: readings(item, t),
        }),
        hint: t("adminOverview.attention.storageHint"),
      };
    case "email_held":
      return {
        icon: MailWarning,
        tone: "warning",
        to: `${ADMIN_PATHS.settings}/plan`,
        title: t("adminOverview.attention.emailHeld", { count }),
        hint: t("adminOverview.attention.emailHeldHint"),
      };
    case "email_expired":
      return {
        icon: MailX,
        tone: "warning",
        to: `${ADMIN_PATHS.settings}/plan`,
        title: t("adminOverview.attention.emailExpired", { count }),
        hint: t("adminOverview.attention.emailExpiredHint"),
      };
    case "email_undelivered":
      return {
        icon: AtSign,
        tone: "warning",
        to: undeliveredTo(detail?.userId),
        title: t("adminOverview.attention.emailUndelivered", { count }),
        hint: t("adminOverview.attention.emailUndeliveredHint", {
          kind: t(`adminOverview.attention.emailKind.${emailKind(detail?.emailKind)}`),
          address: detail?.emailAddress ?? "",
        }),
      };
    case "ai_credit_requests":
      return {
        icon: Sparkles,
        tone: "accent",
        to: ADMIN_PATHS.ai,
        title: t("adminOverview.attention.creditRequests", { count }),
        hint: t("adminOverview.attention.creditRequestsHint", {
          teacherName: detail?.teacherName ?? "",
          used: credits(detail?.used ?? 0, locale),
          allowance: credits(detail?.allowance ?? 0, locale),
        }),
      };
    default:
      return null;
  }
}

/**
 * AttentionList is the Overview's list of what needs doing, most urgent first
 * as the server sends it, each row a link to where it is dealt with. With no
 * rows it says so.
 */
export function AttentionList({
  items,
}: Readonly<{ items: readonly AdminAttention[] }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const rows = items.flatMap((item) => {
    const row = rowOf(item, t, locale);
    return row === null ? [] : [{ kind: item.kind, ...row }];
  });
  if (rows.length === 0) {
    return (
      <div className="p-4.5 pt-0">
        <EmptyState>{t("adminOverview.attention.none")}</EmptyState>
      </div>
    );
  }
  return (
    <ul>
      {rows.map((row) => (
        <li key={row.kind}>
          <Link
            to={row.to}
            className="hover:bg-muted flex items-center gap-3 border-t px-4.5 py-3 transition-colors ease-[ease]"
          >
            <IconTile icon={row.icon} size={30} tone={row.tone} />
            <span className="min-w-0 flex-1">
              <span className="text-ui block leading-normal font-medium">
                {row.title}
              </span>
              {row.hint === "" ? null : (
                <span className="text-muted-fg text-meta block leading-normal wrap-anywhere">
                  {row.hint}
                </span>
              )}
            </span>
            <ChevronRight
              aria-hidden="true"
              className="text-muted-fg size-4 shrink-0"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
