import type { ISODate } from '../domain/types';

const int = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

const dash = '–';
const finite = (v: number) => Number.isFinite(v);

export const fmt = {
  int: (v: number) => (finite(v) ? int.format(Math.round(v)) : dash),
  usd: (v: number) => (finite(v) ? usd0.format(v) : dash),
  usdCents: (v: number) => (finite(v) ? usd2.format(v) : dash),
  pct: (v: number, digits = 2) => (finite(v) ? `${(v * 100).toFixed(digits)}%` : dash),
  roas: (v: number) => (finite(v) ? `${v.toFixed(2)}x` : dash),
  compact: (v: number) => (finite(v) ? compact.format(v) : dash),
  compactUsd: (v: number) => (finite(v) ? `$${compact.format(v)}` : dash),
};

const asDate = (d: ISODate) => new Date(`${d}T00:00:00Z`);
const fmtDate = (d: ISODate, o: Intl.DateTimeFormatOptions) => asDate(d).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });

export const dates = {
  long: (d: ISODate) => fmtDate(d, { month: 'short', day: 'numeric', year: 'numeric' }),
  short: (d: ISODate) => fmtDate(d, { month: 'short', day: 'numeric' }),
  weekday: (d: ISODate) => fmtDate(d, { weekday: 'short' }),
  range(from: ISODate, to: ISODate) {
    if (from === to) return dates.long(from);
    if (from.slice(0, 4) === to.slice(0, 4)) return `${dates.short(from)} – ${dates.long(to)}`;
    return `${dates.long(from)} – ${dates.long(to)}`;
  },
};

/** `2026-12-17 09:12` → `Dec 17, 09:12`. */
export function stamp(at: string): string {
  const [d, t] = at.split(' ');
  return `${dates.short(d as ISODate)}, ${t}`;
}

export function nowStamp(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${fmt.int(n)} ${n === 1 ? one : many}`;
