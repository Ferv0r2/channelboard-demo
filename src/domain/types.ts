export const CHANNELS = ['search', 'social', 'video'] as const;
export type Channel = (typeof CHANNELS)[number];

export const CHANNEL_NAME: Record<Channel, string> = {
  search: 'Search Ads',
  social: 'Social Ads',
  video: 'Video Ads',
};

/** Calendar day as `YYYY-MM-DD`. Only `toISODate` and the date helpers mint it. */
export type ISODate = string & { readonly __brand: 'ISODate' };

export const TOTAL_KEYS = ['impressions', 'clicks', 'spend', 'conversions', 'revenue'] as const;
export type TotalKey = (typeof TOTAL_KEYS)[number];
export type Totals = Record<TotalKey, number>;

/** One campaign's numbers for one day on one channel. Spend is net of tax, in USD. */
export interface FactRow extends Totals {
  date: ISODate;
  channel: Channel;
  campaign: string;
}

export const zeroTotals = (): Totals => ({ impressions: 0, clicks: 0, spend: 0, conversions: 0, revenue: 0 });

export function addInto(target: Totals, row: Totals): Totals {
  for (const k of TOTAL_KEYS) target[k] += row[k];
  return target;
}
