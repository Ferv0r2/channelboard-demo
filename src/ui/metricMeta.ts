import type { MetricKey } from '../domain/metrics';
import { fmt } from './format';

export interface MetricMeta {
  label: string;
  /** Column header, when it differs from the label. */
  column?: string;
  format: (v: number) => string;
  /** Short axis tick. */
  tick: (v: number) => string;
  /** Which direction is good news. `null` for volume metrics like spend. */
  better: 'up' | 'down' | null;
  info: string;
  integerTicks?: boolean;
}

export const METRICS: Record<MetricKey, MetricMeta> = {
  spend: { label: 'Spend', format: fmt.usd, tick: fmt.compactUsd, better: null, info: 'Net of tax. Search Ads cost is reported with 10% tax included and divided by 1.10.' },
  revenue: { label: 'Revenue', format: fmt.usd, tick: fmt.compactUsd, better: 'up', info: 'Conversion value as each channel reports it: Search total conv. value, Social purchase value, Video conv. value.' },
  roas: { label: 'ROAS', format: fmt.roas, tick: (v) => `${v.toFixed(1)}x`, better: 'up', info: 'Revenue ÷ spend.' },
  conversions: { label: 'Conversions', format: fmt.int, tick: fmt.compact, better: 'up', integerTicks: true, info: 'Search total conversions, Social website purchases, Video conversions. Fractional video conversions are rounded for display.' },
  cpa: { label: 'CPA', format: fmt.usdCents, tick: (v) => `$${v.toFixed(0)}`, better: 'down', info: 'Spend ÷ conversions.' },
  clicks: { label: 'Clicks', format: fmt.int, tick: fmt.compact, better: 'up', integerTicks: true, info: 'Social Ads counts link clicks only.' },
  ctr: { label: 'CTR', format: (v) => fmt.pct(v), tick: (v) => fmt.pct(v, 1), better: 'up', info: 'Clicks ÷ impressions.' },
  impressions: { label: 'Impressions', format: fmt.int, tick: fmt.compact, better: 'up', integerTicks: true, info: 'Times an ad was shown.' },
  cpc: { label: 'CPC', format: fmt.usdCents, tick: (v) => `$${v.toFixed(2)}`, better: 'down', info: 'Spend ÷ clicks.' },
  cpm: { label: 'CPM', format: fmt.usdCents, tick: (v) => `$${v.toFixed(0)}`, better: 'down', info: 'Spend ÷ impressions × 1,000.' },
  cvr: { label: 'CVR', format: (v) => fmt.pct(v), tick: (v) => fmt.pct(v, 1), better: 'up', info: 'Conversions ÷ clicks.' },
};

export const KPI_ORDER: MetricKey[] = ['spend', 'revenue', 'roas', 'conversions', 'cpa', 'clicks', 'ctr', 'impressions'];
export const TABLE_METRICS: MetricKey[] = ['spend', 'impressions', 'clicks', 'ctr', 'cpc', 'cpm', 'conversions', 'cvr', 'cpa', 'revenue', 'roas'];

export const COLUMN_PRESETS = {
  overview: { label: 'Overview', keys: ['spend', 'impressions', 'clicks', 'ctr', 'conversions', 'cpa', 'revenue', 'roas'] },
  delivery: { label: 'Delivery', keys: ['spend', 'impressions', 'clicks', 'ctr', 'cpc', 'cpm'] },
  conversion: { label: 'Conversion', keys: ['spend', 'conversions', 'cvr', 'cpa', 'revenue', 'roas'] },
} satisfies Record<string, { label: string; keys: MetricKey[] }>;
export type ColumnPreset = keyof typeof COLUMN_PRESETS;

/** Relative change, or null when either side has no value. */
export function change(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
  return (current - previous) / previous;
}
