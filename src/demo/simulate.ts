import { dayNumber, fromDayNumber, weekday } from '../domain/dates';
import type { Channel, ISODate } from '../domain/types';

/**
 * Fictional advertiser: Northpine Outfitters, an outdoor gear brand. This file
 * invents plausible daily numbers per campaign. The numbers are then written as
 * raw channel exports and read back through the real parsers (see seed.ts).
 */

export const FIRST_DAY = '2026-09-18' as ISODate;
export const LAST_DAY = '2026-12-16' as ISODate;
/** The day after LAST_DAY. Sample files carry it. */
export const NEXT_DAY = '2026-12-17' as ISODate;

export const HOLIDAYS: Record<string, string> = {
  '2026-10-12': 'Columbus Day',
  '2026-10-31': 'Halloween',
  '2026-11-11': 'Veterans Day',
  '2026-11-26': 'Thanksgiving',
  '2026-11-27': 'Black Friday',
  '2026-11-30': 'Cyber Monday',
};

export interface CampaignDef {
  channel: Channel;
  name: string;
  searchType?: 'Keyword' | 'Shopping';
  objective?: 'purchase' | 'click' | 'reach';
  /** Typical daily spend, USD. */
  spend: number;
  ctr: number;
  cpc: number;
  cvr: number;
  /** Average order value, USD. */
  aov: number;
  from: number;
  to: number;
  launched: boolean;
  paused?: [number, number];
  dailyBudget?: number;
  /** Down jacket keywords climb through December. */
  seasonal?: boolean;
  autoBid?: boolean;
}

type DefInput = Omit<CampaignDef, 'channel' | 'name' | 'from' | 'to' | 'launched' | 'paused'> & {
  from?: string;
  to?: string;
  paused?: [string, string];
};

const def = (channel: Channel, name: string, o: DefInput): CampaignDef => ({
  ...o,
  channel,
  name,
  launched: !!o.from,
  from: dayNumber((o.from ?? FIRST_DAY) as ISODate),
  to: o.to ? dayNumber(o.to as ISODate) : Infinity,
  paused: o.paused && [dayNumber(o.paused[0] as ISODate), dayNumber(o.paused[1] as ISODate)],
});

export const CAMPAIGNS: CampaignDef[] = [
  def('search', 'SR_Brand_Desktop', { searchType: 'Keyword', spend: 85, ctr: 0.074, cpc: 0.62, cvr: 0.052, aov: 118 }),
  def('search', 'SR_Brand_Mobile', { searchType: 'Keyword', spend: 130, ctr: 0.081, cpc: 0.48, cvr: 0.041, aov: 104 }),
  def('search', 'SR_Generic_Down-Jackets_MO', { searchType: 'Keyword', spend: 180, ctr: 0.031, cpc: 1.05, cvr: 0.017, aov: 168, seasonal: true }),
  def('search', 'SR_Generic_Outerwear_DT', { searchType: 'Keyword', spend: 150, ctr: 0.026, cpc: 1.25, cvr: 0.015, aov: 182 }),
  def('search', 'SR_Shopping_Winter-Arrivals_2611', { searchType: 'Shopping', spend: 210, ctr: 0.022, cpc: 0.72, cvr: 0.021, aov: 129, from: '2026-11-02' }),
  def('search', 'SR_Competitor_0915', { searchType: 'Keyword', spend: 105, ctr: 0.021, cpc: 1.42, cvr: 0.011, aov: 140, to: '2026-10-31' }),
  def('search', 'SR_Clearance#2', { searchType: 'Keyword', spend: 170, ctr: 0.034, cpc: 0.88, cvr: 0.019, aov: 112, from: '2026-12-01' }),
  def('search', 'SR_Generic_Hiking-Boots_MO', { searchType: 'Keyword', spend: 90, ctr: 0.029, cpc: 0.82, cvr: 0.014, aov: 176 }),
  def('search', 'SR_Shopping#MO_Fleece', { searchType: 'Shopping', spend: 115, ctr: 0.024, cpc: 0.56, cvr: 0.018, aov: 86 }),
  def('social', '[Conv] Winter Clearance_Auto', { objective: 'purchase', spend: 290, ctr: 0.012, cpc: 0.39, cvr: 0.016, aov: 109, from: '2026-11-02' }),
  def('social', '[Retarget] Cart Abandoners_7d', { objective: 'purchase', spend: 105, ctr: 0.015, cpc: 0.31, cvr: 0.03, aov: 116 }),
  def('social', '[Traffic] New Audiences_Interests', { objective: 'click', spend: 85, ctr: 0.0135, cpc: 0.26, cvr: 0.004, aov: 104 }),
  def('social', '[Conv] BFCM_1120-1130', { objective: 'purchase', spend: 480, ctr: 0.011, cpc: 0.46, cvr: 0.026, aov: 118, from: '2026-11-20', to: '2026-11-30', dailyBudget: 600 }),
  def('social', '[Conv] Fall Arrivals_0918', { objective: 'purchase', spend: 225, ctr: 0.0095, cpc: 0.5, cvr: 0.016, aov: 121, to: '2026-10-12' }),
  def('social', '[Conv] Fall Arrivals_0918 - Copy', { objective: 'purchase', spend: 220, ctr: 0.0098, cpc: 0.49, cvr: 0.017, aov: 121, from: '2026-10-13', to: '2026-10-31' }),
  def('social', '[Reach] Brand_25-34_F', { objective: 'reach', spend: 70, ctr: 0.0082, cpc: 0.57, cvr: 0.002, aov: 104, to: '2026-12-14' }),
  def('social', '[Conv] Catalog_All Products', { objective: 'purchase', spend: 175, ctr: 0.0125, cpc: 0.36, cvr: 0.018, aov: 98, from: '2026-10-20' }),
  def('video', 'VID_Brand_15s', { spend: 145, ctr: 0.0041, cpc: 0.18, cvr: 0.0018, aov: 112 }),
  def('video', 'VID_6s_Winter', { spend: 105, ctr: 0.0032, cpc: 0.11, cvr: 0.0009, aov: 104, from: '2026-11-16' }),
  def('video', 'VID_Remarketing_Viewers', { spend: 65, ctr: 0.0074, cpc: 0.29, cvr: 0.007, aov: 118, paused: ['2026-11-09', '2026-11-15'] }),
  def('video', 'US_AutoBid_Conv_2610', { spend: 230, ctr: 0.0068, cpc: 0.33, cvr: 0.0065, aov: 125, from: '2026-10-06', autoBid: true }),
  def('video', 'VID_Fall_InStream_30s', { spend: 130, ctr: 0.0036, cpc: 0.16, cvr: 0.0012, aov: 118, to: '2026-10-25' }),
  def('video', 'VID_Winter-Lookbook_InFeed', { spend: 85, ctr: 0.0058, cpc: 0.21, cvr: 0.0028, aov: 132, from: '2026-11-23' }),
];

export type Rng = () => number;

/** mulberry32: small, seedable, good enough for demo noise. */
export function rng(seed: number): Rng {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(r: Rng): number {
  let u = 0;
  while (!u) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

const lognormal = (r: Rng, s: number) => Math.exp(s * gauss(r) - (s * s) / 2);

function poisson(r: Rng, lambda: number): number {
  if (lambda <= 0) return 0;
  if (lambda > 40) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * gauss(r)));
  const limit = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= r();
  } while (p > limit);
  return k - 1;
}

const cents = (v: number) => Math.round(v * 100) / 100;

export interface SimRow {
  date: ISODate;
  def: CampaignDef;
  impressions: number;
  clicks: number;
  spend: number;
  conversions: number;
  reach: number;
  revenue: number;
  /** Raw cell text that replaces a value when the row is written, to mimic a hand edit in a spreadsheet. */
  rawSpend?: string;
}

/** Weekday multipliers, Sunday first. */
const WEEKDAY: Record<Channel, number[]> = {
  search: [0.86, 1.07, 1.05, 1.03, 1, 0.93, 0.74],
  social: [1.06, 0.97, 0.98, 0.98, 0.99, 1, 1.02],
  video: [1.12, 0.95, 0.96, 0.96, 0.97, 1, 1.1],
};

const D = (s: string) => dayNumber(s as ISODate);
const START = D(FIRST_DAY);
const BFCM: [number, number] = [D('2026-11-20'), D('2026-11-30')];
const BLACK_FRIDAY = D('2026-11-27');
const THANKSGIVING = D('2026-11-26');
const CYBER_MONDAY = D('2026-11-30');
const DECEMBER = D('2026-12-01');

export function simulateDay(k: CampaignDef, date: ISODate, r: Rng): SimRow | null {
  const n = dayNumber(date);
  if (n < k.from || n > k.to) return null;
  const zero = { date, def: k, impressions: 0, clicks: 0, spend: 0, conversions: 0, reach: 0, revenue: 0 };
  if (k.paused && n >= k.paused[0] && n <= k.paused[1]) return k.channel === 'video' ? zero : null;

  const progress = Math.min(1, (n - START) / 89);
  let volume = WEEKDAY[k.channel][weekday(date)]! * (k.channel === 'social' ? 0.9 + 0.2 * progress : 0.82 + 0.36 * progress);
  let convRate = 1;
  if (k.seasonal && n >= DECEMBER) volume *= 1.3 + 0.035 * (n - DECEMBER);
  if (n === THANKSGIVING) volume *= k.channel === 'search' ? 0.78 : 0.92;
  if (n === CYBER_MONDAY && k.channel === 'search') volume *= 1.18;
  if (date === '2026-10-31') volume *= 0.92;
  if (date === '2026-11-11') volume *= 1.12;
  if (k.channel === 'social' && n >= BFCM[0] && n <= BFCM[1]) {
    const peak = Math.max(0, 1 - Math.abs(n - BLACK_FRIDAY) / 7);
    volume *= 1.3 + 0.35 * peak;
    convRate *= 1.25 + 0.3 * peak;
  }
  if (k.channel === 'social' && weekday(date) === 0) convRate *= 1.35;
  if (k.launched && n - k.from < 5) volume *= 0.55 + 0.09 * (n - k.from);

  const cpc = k.cpc * lognormal(r, 0.06);
  const ctr = k.ctr * lognormal(r, 0.08);
  let clicks = Math.round((k.spend * volume * lognormal(r, 0.11)) / cpc);
  let spend = cents(clicks * cpc);
  let impressions = Math.round(clicks / ctr);
  if (k.dailyBudget && spend > k.dailyBudget) {
    const cap = cents(k.dailyBudget * (0.991 + 0.009 * r()));
    const q = cap / spend;
    clicks = Math.round(clicks * q);
    impressions = Math.round(impressions * q);
    spend = cap;
  }
  const lambda = clicks * k.cvr * convRate * lognormal(r, 0.2);
  const conversions = k.channel === 'video' ? (lambda < 3 && r() < 0.15 ? 0 : cents(lambda)) : poisson(r, lambda);
  const aov = k.aov * (n >= BFCM[0] && n <= BFCM[1] ? 0.82 : 1) * (k.seasonal && n >= DECEMBER ? 1.22 : 1);
  const reach = Math.round(impressions / (1.15 + 0.5 * r()));
  const revenue = cents(conversions * aov * lognormal(r, 0.15));
  return { date, def: k, impressions, clicks, spend, conversions, reach, revenue };
}

/** Every campaign-day from FIRST_DAY to LAST_DAY. Video Ads lags: it has no row for LAST_DAY. */
export function simulateHistory(): SimRow[] {
  const r = rng(20261216);
  const out: SimRow[] = [];
  for (let n = START; n <= D(LAST_DAY); n++) {
    const date = fromDayNumber(n);
    for (const k of CAMPAIGNS) {
      if (k.channel === 'video' && date === LAST_DAY) continue;
      const row = simulateDay(k, date, r);
      if (row) out.push(row);
    }
  }
  return out;
}
