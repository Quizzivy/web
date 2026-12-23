/** One string of the product, as the review sheet lists it. */
export type Row = {
  group: number;
  surface: string;
  key: string;
  vi: string;
  en: string;
  used: string[];
};
export const GROUPS: readonly (readonly [string, RegExp])[];
export function cell(value: string): string;
export function rows(): Row[];
export function sheet(list: readonly Row[]): string;
