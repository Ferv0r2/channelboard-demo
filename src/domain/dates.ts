import type { ISODate } from './types';

const DAY_MS = 86_400_000;

export function toISODate(year: number, month: number, day: number): ISODate | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  const valid = d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
  return valid ? (d.toISOString().slice(0, 10) as ISODate) : null;
}

export const dayNumber = (d: ISODate): number =>
  Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY_MS;

export const fromDayNumber = (n: number): ISODate => new Date(n * DAY_MS).toISOString().slice(0, 10) as ISODate;

export const addDays = (d: ISODate, n: number): ISODate => fromDayNumber(dayNumber(d) + n);

/** Inclusive day count from `a` to `b`. */
export const spanDays = (a: ISODate, b: ISODate): number => dayNumber(b) - dayNumber(a) + 1;

export function eachDay(a: ISODate, b: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let n = dayNumber(a); n <= dayNumber(b); n++) out.push(fromDayNumber(n));
  return out;
}

/** 0 = Sunday. */
export const weekday = (d: ISODate): number => new Date(dayNumber(d) * DAY_MS).getUTCDay();

export const minDate = (a: ISODate, b: ISODate): ISODate => (a < b ? a : b);
export const maxDate = (a: ISODate, b: ISODate): ISODate => (a > b ? a : b);

export interface DateRange {
  from: ISODate;
  to: ISODate;
}
