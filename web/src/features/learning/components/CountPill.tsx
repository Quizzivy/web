import { useLocale } from "@/lib/i18n/useLocale";

/** CountPill is how many things a tab holds, after its name. */
export function CountPill({ children }: Readonly<{ children: number }>) {
  const figure = new Intl.NumberFormat(useLocale());
  return (
    <span className="bg-muted text-muted-fg rounded-full px-1.75 py-px text-xs leading-normal font-medium tabular-nums">
      {figure.format(children)}
    </span>
  );
}
