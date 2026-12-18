import { hasData, type Coverage } from './coverage';
import { eachDay, minDate, type DateRange } from './dates';
import { addInto, zeroTotals, type Channel, type FactRow, type ISODate, type Totals } from './types';

export interface Derived extends Totals {
  ctr: number;
  cpc: number;
  cpm: number;
  cvr: number;
  cpa: number;
  roas: number;
}
export type MetricKey = keyof Derived;

/** Ratios are `NaN` when the denominator is zero, so the UI can print a dash instead of a misleading 0. */
export function derive(t: Totals): Derived {
  const div = (a: number, b: number) => (b ? a / b : NaN);
  return {
    ...t,
    ctr: div(t.clicks, t.impressions),
    cpc: div(t.spend, t.clicks),
    cpm: div(t.spend * 1000, t.impressions),
    cvr: div(t.conversions, t.clicks),
    cpa: div(t.spend, t.conversions),
    roas: div(t.revenue, t.spend),
  };
}

const inScope = (r: FactRow, range: DateRange, channels: readonly Channel[]) =>
  r.date >= range.from && r.date <= range.to && channels.includes(r.channel);

export function sumRows(rows: readonly FactRow[], range: DateRange, channels: readonly Channel[]): Totals {
  const t = zeroTotals();
  for (const r of rows) if (inScope(r, range, channels)) addInto(t, r);
  return t;
}

export interface DailyPoint {
  date: ISODate;
  /** Selected channels with no data for this day. */
  missing: Channel[];
  /** Every selected channel is missing: values are NaN. */
  empty: boolean;
  values: Derived;
}

export function dailySeries(rows: readonly FactRow[], range: DateRange, channels: readonly Channel[], coverage: Coverage): DailyPoint[] {
  const days = eachDay(range.from, range.to);
  const totals = new Map(days.map((d) => [d, zeroTotals()]));
  for (const r of rows) if (inScope(r, range, channels)) addInto(totals.get(r.date)!, r);
  return days.map((date) => {
    const missing = channels.filter((c) => !hasData(coverage, c, date));
    const empty = missing.length === channels.length;
    const t = totals.get(date)!;
    const values = empty ? derive({ impressions: NaN, clicks: NaN, spend: NaN, conversions: NaN, revenue: NaN }) : derive(t);
    return { date, missing, empty, values };
  });
}

export type CampaignStatus = 'active' | 'paused' | 'idle';

export interface CampaignSummary extends Derived {
  channel: Channel;
  campaign: string;
  status: CampaignStatus;
}

/**
 * Exports carry no status column, so status comes from spend. Active: spend on
 * the range's last day, or on the channel's last reported day when it lags.
 * Paused: spend earlier in the range only. Idle: no spend in the range.
 */
export function campaignSummaries(rows: readonly FactRow[], range: DateRange, channels: readonly Channel[], coverage: Coverage): CampaignSummary[] {
  const groups = new Map<string, { channel: Channel; campaign: string; totals: Totals; live: boolean }>();
  for (const r of rows) {
    if (!channels.includes(r.channel)) continue;
    const key = `${r.channel}|${r.campaign}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { channel: r.channel, campaign: r.campaign, totals: zeroTotals(), live: false }));
    if (r.date < range.from || r.date > range.to) continue;
    addInto(g.totals, r);
    const lastDay = minDate(range.to, coverage.spans[r.channel]?.last ?? range.to);
    if (r.date === lastDay && r.spend > 0) g.live = true;
  }
  return [...groups.values()].map((g) => ({
    ...derive(g.totals),
    channel: g.channel,
    campaign: g.campaign,
    status: g.live ? 'active' : g.totals.spend > 0 ? 'paused' : 'idle',
  }));
}
