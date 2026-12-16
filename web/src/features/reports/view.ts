import { CircleAlert, Flag, TrendingDown, UserX, type LucideIcon } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { formatDayMonth } from "@/lib/i18n/schedule";
import type { WatchReason } from "./api";

/** DASH stands where a figure has nothing to count. */
export const DASH = "—";

/** percentText is a percentage as the cards write it, "72%", or the dash. */
export function percentText(value: number | null): string {
  return value === null ? DASH : `${Math.round(value)}%`;
}

/**
 * Change is a figure's change against the previous period as the deck
 * writes it: its sign and size, whole. There is none when the change is
 * zero once rounded or cannot be worked out, and then no arrow shows.
 */
export type Change = Readonly<{ up: boolean; text: string }>;

/** change reads `delta`; "+4", "−3" with the minus sign (U+2212). */
export function change(delta: number | null): Change | null {
  if (delta === null || !Number.isFinite(delta)) return null;
  const whole = Math.round(delta);
  if (whole === 0) return null;
  return { up: whole > 0, text: `${whole > 0 ? "+" : "−"}${Math.abs(whole)}` };
}

/** weekLabel names a week by its Monday: "22/9", "22 Sep" (Q1). */
export function weekLabel(monday: string, locale: Locale): string {
  if (locale !== "vi") return formatDayMonth(monday, locale);
  const [, month, day] = monday.split("-").map(Number);
  return `${day}/${month}`;
}

/**
 * chartDomain is the range the weekly bars are scaled over: the averages'
 * lowest and highest, rounded out to tens, at least ten apart. Weeks with no
 * average do not count; with none at all it is 0 to 100.
 */
export function chartDomain(values: readonly (number | null)[]): [number, number] {
  const known = values.filter((value): value is number => value !== null);
  if (known.length === 0) return [0, 100];
  const low = Math.floor(Math.min(...known) / 10) * 10;
  const high = Math.max(low + 10, Math.ceil(Math.max(...known) / 10) * 10);
  return [low, high];
}

/** skillTone is a skill bar's colour: warning below 65, otherwise accent. */
export function skillTone(percent: number): "warning" | "accent" {
  return percent < 65 ? "warning" : "accent";
}

/** ReasonLook is a watch-list chip's icon and tone, as the deck draws them. */
export type ReasonLook = Readonly<{ icon: LucideIcon; tone: "danger" | "warning" }>;

/** REASONS gives each reason its chip: two in danger (D8), two in warning. */
export const REASONS: Readonly<Record<WatchReason, ReasonLook>> = {
  average_dropped: { icon: TrendingDown, tone: "danger" },
  flagged_attempts: { icon: Flag, tone: "danger" },
  missed_assignments: { icon: CircleAlert, tone: "warning" },
  never_signed_in: { icon: UserX, tone: "warning" },
};
