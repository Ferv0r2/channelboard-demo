import { csvCell, quoteCell } from '../domain/csv';
import { dayNumber } from '../domain/dates';
import type { Channel, ISODate } from '../domain/types';
import { CAMPAIGNS, rng, type SimRow } from './simulate';

/**
 * Writers for the three fictional export formats. Each keeps the quirks a
 * parser has to survive: title lines, quoted numbers with separators,
 * tax-inclusive cost, result types, " --" blanks and trailing total rows.
 */

const ORDER = new Map(CAMPAIGNS.map((k, i) => [k.name, i]));
const rank = (r: SimRow) => ORDER.get(r.def.name)!;
const usd = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int = new Intl.NumberFormat('en-US');
const cents = (v: number) => Math.round(v * 100) / 100;

const paddedUsDate = (d: ISODate) => `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}`;
const longDate = (d: ISODate) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export interface WriteOptions {
  /** A stray note a person typed under the data in a spreadsheet. */
  memo?: string;
  currency?: string;
  /** Shuffles the per-day account totals, the way the video export orders them. */
  seed?: number;
}

function writeSearch(rows: SimRow[], from: ISODate, to: ISODate, o: WriteOptions): string {
  const list = [...rows].sort((a, b) => a.date.localeCompare(b.date) || rank(a) - rank(b));
  const out = [
    [quoteCell(`Daily campaign performance (${paddedUsDate(from)} - ${paddedUsDate(to)})`), quoteCell('northpine-outfitters')].join(','),
    ['Day', 'Campaign type', 'Campaign', 'Impressions', 'Clicks', 'CTR (%)', 'Avg. CPC (incl. tax)', 'Cost (incl. tax)', 'Total conversions', 'Total conv. value'].map(quoteCell).join(','),
  ];
  for (const r of list) {
    const gross = cents(r.spend * 1.1);
    out.push(
      [
        paddedUsDate(r.date),
        r.def.searchType ?? 'Keyword',
        r.def.name,
        int.format(r.impressions),
        int.format(r.clicks),
        r.impressions ? String(+((r.clicks / r.impressions) * 100).toFixed(2)) : '0',
        `$${usd.format(r.clicks ? gross / r.clicks : 0)}`,
        `$${usd.format(gross)}`,
        int.format(r.conversions),
        `$${usd.format(r.revenue)}`,
      ]
        .map(quoteCell)
        .join(','),
    );
  }
  if (o.memo) out.push(o.memo + ','.repeat(9));
  return '﻿' + out.join('\n') + '\n';
}

const RESULT_TYPE = { purchase: 'Website purchases', click: 'Link clicks', reach: 'Reach' } as const;

function writeSocial(rows: SimRow[], o: WriteOptions): string {
  const list = [...rows].sort((a, b) => b.date.localeCompare(a.date) || a.def.name.localeCompare(b.def.name));
  const header = ['Report start', 'Report end', 'Campaign name', 'Attribution window', 'Result type', 'Results', 'Reach', 'Impressions', 'Link clicks', 'Cost per result', `Spend (${o.currency ?? 'USD'})`, 'Purchase value'];
  const out = [header.map(csvCell).join(',')];
  for (const r of list) {
    const objective = r.def.objective ?? 'purchase';
    const results = objective === 'click' ? r.clicks : objective === 'reach' ? r.reach : r.conversions;
    out.push(
      [
        r.date,
        r.date,
        r.def.name,
        '7-day click or 1-day view',
        results ? RESULT_TYPE[objective] : '',
        results || '',
        r.reach,
        r.impressions,
        r.clicks,
        results ? String(+(r.spend / results).toFixed(6)) : '',
        r.rawSpend ?? r.spend,
        objective === 'purchase' && results ? r.revenue : '',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return '﻿' + out.join('\n') + '\n';
}

interface Sum {
  impressions: number;
  clicks: number;
  spend: number;
  conversions: number;
  revenue: number;
}

function writeVideo(rows: SimRow[], from: ISODate, to: ISODate, o: WriteOptions): string {
  const list = [...rows].sort((a, b) => rank(a) - rank(b) || a.date.localeCompare(b.date));
  const big = (v: number) => (v >= 1000 ? quoteCell(int.format(v)) : String(v));
  const bigMoney = (v: number) => (v >= 1000 ? quoteCell(usd.format(v)) : v.toFixed(2));
  const line = (day: string, status: string, campaign: string, s: Sum) =>
    [
      day,
      status,
      campaign,
      'USD',
      big(s.impressions),
      big(s.clicks),
      s.impressions ? `${((s.clicks / s.impressions) * 100).toFixed(2)}%` : ' --',
      s.clicks ? (s.spend / s.clicks).toFixed(2) : ' --',
      s.spend ? s.spend.toFixed(2) : ' --',
      s.conversions.toFixed(2),
      s.conversions ? (s.spend / s.conversions).toFixed(2) : ' --',
      bigMoney(s.revenue),
    ].join(',');
  const add = (t: Sum, r: Sum): Sum => ({
    impressions: t.impressions + r.impressions,
    clicks: t.clicks + r.clicks,
    spend: cents(t.spend + r.spend),
    conversions: cents(t.conversions + r.conversions),
    revenue: cents(t.revenue + r.revenue),
  });
  const zero: Sum = { impressions: 0, clicks: 0, spend: 0, conversions: 0, revenue: 0 };
  const days = [...new Set(list.map((r) => r.date))].sort();
  const byDay = (keep: (r: SimRow) => boolean) => days.map((d) => [d, list.filter((r) => r.date === d && keep(r)).reduce(add, zero)] as const);
  const all = list.reduce(add, zero);
  const shuffle = rng(o.seed ?? 7);

  const out = ['Campaign report', `${longDate(from)} - ${longDate(to)}`, 'Day,Campaign status,Campaign,Currency code,Impressions,Clicks,CTR,Avg. CPC,Cost,Conversions,Cost / conv.,Conv. value'];
  for (const r of list) out.push(line(r.date, r.def.to < dayNumber(to) ? 'Paused' : 'Enabled', r.def.name, r));
  out.push(line(' --', 'Total: Campaigns', ' --', all));
  for (const [d, t] of byDay(() => true)) out.push(line(d, 'Total: Campaigns', ' --', t));
  out.push(line('', 'Total: Account', '', all));
  for (const [d, t] of byDay(() => true).sort(() => shuffle() - 0.5)) out.push(line(d, 'Total: Account', '', t));
  for (const [d, t] of byDay((r) => !r.def.autoBid)) out.push(line(d, 'Total: Video campaigns', '', t));
  for (const [d, t] of byDay((r) => !!r.def.autoBid)) out.push(line(d, 'Total: Auto-bid campaigns', '', t));
  if (o.memo) out.push(o.memo + ','.repeat(11));
  return out.join('\n') + '\n';
}

export function writeExport(channel: Channel, rows: SimRow[], from: ISODate, to: ISODate, o: WriteOptions = {}): string {
  if (channel === 'search') return writeSearch(rows, from, to, o);
  if (channel === 'social') return writeSocial(rows, o);
  return writeVideo(rows, from, to, o);
}

const compact = (d: ISODate) => d.replace(/-/g, '');

export const exportFileName = {
  search: (from: ISODate, to: ISODate) => `search-ads_daily-campaigns_${compact(from)}${from < to ? '-' + compact(to) : ''}.csv`,
  social: (from: ISODate, to: ISODate) => `social-ads_export_${from}_${to}.csv`,
  video: (copy: number) => `Campaign report (${copy}).csv`,
};
