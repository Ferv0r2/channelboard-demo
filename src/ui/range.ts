import type { Coverage } from '../domain/coverage';
import { addDays, maxDate, minDate, spanDays, weekday, type DateRange } from '../domain/dates';
import type { ISODate } from '../domain/types';

export const PRESETS = {
  latest: 'Latest day',
  '7d': 'Last 7 days',
  '14d': 'Last 14 days',
  '30d': 'Last 30 days',
  thisWeek: 'This week',
  lastWeek: 'Last week',
  thisMonth: 'This month',
  lastMonth: 'Last month',
  custom: 'Custom',
} as const;
export type Preset = keyof typeof PRESETS;

export type RangeSelection = { preset: Exclude<Preset, 'custom'> } | { preset: 'custom'; from: ISODate; to: ISODate };

const clampRange = (r: DateRange, c: Coverage): DateRange => ({ from: maxDate(r.from, c.earliest), to: minDate(r.to, c.latest) });

/** Presets end on the data-as-of date, so every channel is complete. "Latest day" is the newest day any channel has. */
export function presetRange(preset: Exclude<Preset, 'custom'>, c: Coverage): DateRange {
  const end = c.asOf;
  const monday = addDays(end, -((weekday(end) + 6) % 7));
  const monthStart = `${end.slice(0, 8)}01` as ISODate;
  switch (preset) {
    case 'latest':
      return { from: c.latest, to: c.latest };
    case '7d':
      return clampRange({ from: addDays(end, -6), to: end }, c);
    case '14d':
      return clampRange({ from: addDays(end, -13), to: end }, c);
    case '30d':
      return clampRange({ from: addDays(end, -29), to: end }, c);
    case 'thisWeek':
      return clampRange({ from: monday, to: end }, c);
    case 'lastWeek':
      return clampRange({ from: addDays(monday, -7), to: addDays(monday, -1) }, c);
    case 'thisMonth':
      return clampRange({ from: monthStart, to: end }, c);
    case 'lastMonth': {
      const to = addDays(monthStart, -1);
      return clampRange({ from: `${to.slice(0, 8)}01` as ISODate, to }, c);
    }
  }
}

export function resolveRange(sel: RangeSelection, c: Coverage): DateRange {
  if (sel.preset !== 'custom') return presetRange(sel.preset, c);
  const r = clampRange(sel, c);
  return r.from <= r.to ? r : { from: r.to, to: r.from };
}

/** The same number of days right before `r`, or null when that is before the first data. */
export function previousRange(r: DateRange, c: Coverage): DateRange | null {
  const len = spanDays(r.from, r.to);
  const prev = { from: addDays(r.from, -len), to: addDays(r.from, -1) };
  return prev.from >= c.earliest ? prev : null;
}

export function shiftRange(r: DateRange, direction: -1 | 1, c: Coverage): DateRange {
  const len = spanDays(r.from, r.to);
  if (direction < 0) {
    const from = maxDate(addDays(r.from, -len), c.earliest);
    return { from, to: addDays(from, len - 1) };
  }
  const to = minDate(addDays(r.to, len), c.latest);
  return { from: addDays(to, -(len - 1)), to };
}
