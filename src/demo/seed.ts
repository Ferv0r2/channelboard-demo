import { addDays, type DateRange } from '../domain/dates';
import { parseExport, round2, type ParsedExport } from '../domain/parsers';
import { applyUpsert, factKey, planUpsert, type FactTable } from '../domain/upsert';
import { CHANNEL_NAME, CHANNELS, TOTAL_KEYS, type Channel, type FactRow, type ISODate, type TotalKey } from '../domain/types';
import { CAMPAIGNS, FIRST_DAY, LAST_DAY, NEXT_DAY, rng, simulateDay, simulateHistory, type SimRow } from './simulate';
import { exportFileName, writeExport, type WriteOptions } from './writers';

export type Role = 'admin' | 'staff';

export interface User {
  email: string;
  name: string;
  role: Role;
  status: 'active' | 'invited' | 'deactivated';
  lastSeen: string | null;
  added: string;
  inviteExpires?: string;
}

export interface UploadEntry {
  id: string;
  at: string;
  by: string;
  fileName: string;
  channel: Channel | null;
  period: DateRange | null;
  rows: number;
  added: number;
  replaced: number;
  changed: number;
  errors: number;
  failure?: string;
}

export interface FieldChange {
  field: TotalKey;
  before: number;
  after: number;
}

export type ChangeAction = 'Upload' | 'Row replaced' | 'Role changed' | 'Status changed' | 'Export' | 'User invited' | 'Invite canceled';

export interface ChangeEntry {
  id: string;
  at: string;
  by: string;
  action: ChangeAction;
  target: string;
  detail: string;
  changes?: FieldChange[];
}

export const ADVERTISER = 'Northpine Outfitters';
export const DEMO_PASSWORD = 'demo1234';

export const SEED_USERS: User[] = [
  { email: 'admin@demo', name: 'Maya Brooks', role: 'admin', status: 'active', lastSeen: '2026-12-17 09:10', added: '2026-03-02' },
  { email: 'daniel.ortiz@demo', name: 'Daniel Ortiz', role: 'staff', status: 'active', lastSeen: '2026-12-16 10:20', added: '2026-03-02' },
  { email: 'staff@demo', name: 'Priya Nair', role: 'staff', status: 'active', lastSeen: '2026-12-16 17:52', added: '2026-05-11' },
  { email: 'tom.becker@demo', name: 'Tom Becker', role: 'staff', status: 'active', lastSeen: '2026-12-17 09:20', added: '2026-08-24' },
  { email: 'jordan.lee@demo', name: '', role: 'staff', status: 'invited', lastSeen: null, added: '2026-12-17', inviteExpires: '2026-12-24' },
  { email: 'sam.walsh@demo', name: 'Sam Walsh', role: 'staff', status: 'deactivated', lastSeen: '2026-11-27 18:31', added: '2026-06-15' },
];

function mustParse(text: string): ParsedExport {
  const p = parseExport(text);
  if (!p.ok) throw new Error(`Demo export failed to parse: ${p.error}`);
  return p;
}

const within = (rows: SimRow[], channel: Channel, from: ISODate, to: ISODate) =>
  rows.filter((r) => r.def.channel === channel && r.date >= from && r.date <= to);

/** A purchase attributed late: the re-downloaded export carries one more conversion for this row. */
const latePurchase = (r: SimRow): SimRow => ({ ...r, conversions: round2(r.conversions + 1), revenue: round2(r.revenue + r.def.aov) });
const swap = (rows: SimRow[], name: string, f: (r: SimRow) => SimRow) => rows.map((r) => (r.def.name === name ? f(r) : r));

export interface SampleFile {
  id: 'search' | 'social' | 'video' | 'social-eur';
  channel: Channel;
  title: string;
  note: string;
  fileName: string;
}

export const SAMPLE_FILES: SampleFile[] = [
  {
    id: 'search',
    channel: 'search',
    title: 'Search Ads, Dec 16 to 17',
    note: 'Dec 16 re-downloaded with one late purchase. One stray note row.',
    fileName: exportFileName.search(LAST_DAY, NEXT_DAY),
  },
  {
    id: 'social',
    channel: 'social',
    title: 'Social Ads, Dec 16 to 17',
    note: 'Dec 16 re-downloaded with one late purchase. One hand-edited spend cell.',
    fileName: exportFileName.social(LAST_DAY, NEXT_DAY),
  },
  {
    id: 'video',
    channel: 'video',
    title: 'Video Ads, Dec 15 to 17',
    note: 'Fills the lagging days. One changed row on Dec 15, total rows, one note row.',
    fileName: exportFileName.video(15),
  },
  {
    id: 'social-eur',
    channel: 'social',
    title: 'Social Ads, EUR account',
    note: 'Exported from a EUR account. The whole file is rejected.',
    fileName: `social-ads_export_EUR-account_${NEXT_DAY}.csv`,
  },
];

let history: SimRow[] | null = null;
const simulated = () => (history ??= simulateHistory());

/** Raw text of each sample file. `scripts/generate-samples.ts` writes these to public/samples. */
export function buildSampleTexts(): Record<SampleFile['id'], string> {
  const all = simulated();
  const r = rng(20261217);
  const fresh = (channel: Channel, date: ISODate) =>
    CAMPAIGNS.filter((k) => k.channel === channel)
      .map((k) => simulateDay(k, date, r))
      .filter((x): x is SimRow => !!x);

  const searchNew = fresh('search', NEXT_DAY);
  const socialNew = fresh('social', NEXT_DAY);
  const videoLagging = fresh('video', LAST_DAY);
  const videoNew = fresh('video', NEXT_DAY);
  const videoFrom = addDays(LAST_DAY, -1);

  return {
    search: writeExport('search', [...swap(within(all, 'search', LAST_DAY, LAST_DAY), 'SR_Brand_Mobile', latePurchase), ...searchNew], LAST_DAY, NEXT_DAY, {
      memo: 'Note: recheck Dec 17 numbers before the weekly report',
    }),
    social: writeExport(
      'social',
      [
        ...swap(within(all, 'social', LAST_DAY, LAST_DAY), '[Retarget] Cart Abandoners_7d', latePurchase),
        ...swap(socialNew, '[Conv] Catalog_All Products', (x) => ({ ...x, rawSpend: 'pending' })),
      ],
      LAST_DAY,
      NEXT_DAY,
    ),
    video: writeExport('video', [...swap(within(all, 'video', videoFrom, videoFrom), 'US_AutoBid_Conv_2610', latePurchase), ...videoLagging, ...videoNew], videoFrom, NEXT_DAY, {
      seed: 11,
      memo: 'Note: confirm Dec 16 spend with the channel rep',
    }),
    'social-eur': writeExport(
      'social',
      socialNew.filter((x) => x.def.objective === 'purchase').map((x) => ({ ...x, spend: round2(x.spend * 0.94), revenue: round2(x.revenue * 0.94) })),
      NEXT_DAY,
      NEXT_DAY,
      { currency: 'EUR' },
    ),
  };
}

/** Prefilled uploads, oldest first: [time, channel, from, to, by, options]. */
type HistoryItem = [string, Channel | null, string, string, string, WriteOptions & { copy?: number; failure?: string; latePurchases?: number }];
const UPLOAD_HISTORY: HistoryItem[] = [
  ['2026-12-14 09:19', 'search', '2026-12-11', '2026-12-13', 'Maya Brooks', {}],
  ['2026-12-14 09:26', 'social', '2026-12-11', '2026-12-13', 'Maya Brooks', {}],
  ['2026-12-14 10:31', 'video', '2026-12-11', '2026-12-13', 'Maya Brooks', { copy: 11 }],
  ['2026-12-15 09:15', 'search', '2026-12-14', '2026-12-14', 'Priya Nair', { memo: 'Note: brand keyword clicks look high' }],
  ['2026-12-15 09:21', 'social', '2026-12-14', '2026-12-14', 'Priya Nair', {}],
  ['2026-12-15 09:58', null, '', '', 'Priya Nair', { copy: 12, failure: "Couldn't recognize this file. No known header row in the first 10 lines." }],
  ['2026-12-15 10:05', 'video', '2026-12-14', '2026-12-14', 'Priya Nair', { copy: 13 }],
  ['2026-12-16 09:40', 'search', '2026-12-15', '2026-12-15', 'Daniel Ortiz', {}],
  ['2026-12-16 09:47', 'social', '2026-12-13', '2026-12-15', 'Daniel Ortiz', { latePurchases: 2 }],
  ['2026-12-16 10:12', 'video', '2026-12-15', '2026-12-15', 'Daniel Ortiz', { copy: 14 }],
  ['2026-12-17 09:12', 'search', '2026-12-16', '2026-12-16', 'Tom Becker', {}],
  ['2026-12-17 09:18', 'social', '2026-12-16', '2026-12-16', 'Tom Becker', {}],
];

export const fieldChanges = (before: FactRow, after: FactRow): FieldChange[] =>
  TOTAL_KEYS.filter((k) => before[k] !== after[k]).map((field) => ({ field, before: before[field], after: after[field] }));

export interface Seed {
  facts: Map<string, FactRow>;
  uploads: UploadEntry[];
  changes: ChangeEntry[];
  users: User[];
}

/**
 * The starting workspace. Every fact row goes through the same writer and
 * parser path as an uploaded file, so the seed exercises the parsers too.
 */
export function buildSeed(): Seed {
  const all = simulated();
  let facts: FactTable = new Map();
  for (const channel of CHANNELS) {
    const last = channel === 'video' ? addDays(LAST_DAY, -1) : LAST_DAY;
    const parsed = mustParse(writeExport(channel, within(all, channel, FIRST_DAY, last), FIRST_DAY, last));
    if (parsed.errors.length) throw new Error(`Demo export has row errors: ${parsed.errors[0]!.message}`);
    facts = applyUpsert(facts, planUpsert(facts, channel, parsed.rows));
  }

  const uploads: UploadEntry[] = [];
  const changes: ChangeEntry[] = [];
  const loadedThrough: Partial<Record<Channel, ISODate>> = {};
  UPLOAD_HISTORY.forEach(([at, channel, fromRaw, toRaw, by, o], i) => {
    const id = `seed-${i}`;
    if (!channel) {
      const fileName = exportFileName.video(o.copy ?? 0);
      uploads.push({ id, at, by, fileName, channel: null, period: null, rows: 0, added: 0, replaced: 0, changed: 0, errors: 0, failure: o.failure });
      changes.push({ id, at, by, action: 'Upload', target: fileName, detail: `Failed: ${o.failure}` });
      return;
    }
    const from = fromRaw as ISODate;
    const to = toRaw as ISODate;
    const fileName = channel === 'video' ? exportFileName.video(o.copy ?? 0) : exportFileName[channel](from, to);
    const parsed = mustParse(writeExport(channel, within(all, channel, from, to), from, to, o));
    // Rows on days already loaded were replaced. A few carried a late purchase.
    const done = loadedThrough[channel] ?? addDays(from, -1);
    const again = parsed.rows.filter((x) => x.date <= done);
    const late = again.filter((x) => x.conversions >= 1).slice(0, o.latePurchases ?? 0);
    const entry: UploadEntry = {
      id, at, by, fileName, channel,
      period: { from, to },
      rows: parsed.rows.length + parsed.errors.length,
      added: parsed.rows.length - again.length,
      replaced: again.length,
      changed: late.length,
      errors: parsed.errors.length,
    };
    uploads.push(entry);
    loadedThrough[channel] = to > done ? to : done;
    changes.push({ id, at, by, action: 'Upload', target: fileName, detail: uploadDetail(entry) });
    late.forEach((x, j) => {
      const after = facts.get(factKey({ ...x, channel }))!;
      const before = { ...after, conversions: after.conversions - 1, revenue: round2(after.revenue - after.revenue / after.conversions) };
      changes.push({ id: `${id}-${j}`, at, by, action: 'Row replaced', target: rowLabel(after), detail: '', changes: fieldChanges(before, after) });
    });
  });

  const weekFrom = '2026-12-09' as ISODate;
  const weekTo = '2026-12-15' as ISODate;
  const weekRows = [...facts.values()].filter((f) => f.date >= weekFrom && f.date <= weekTo && f.spend > 0);
  const weekCampaigns = new Set(weekRows.map((f) => `${f.channel}|${f.campaign}`)).size;
  changes.push(
    { id: 'seed-role', at: '2026-11-27 18:40', by: 'Maya Brooks', action: 'Role changed', target: 'Sam Walsh (sam.walsh@demo)', detail: 'Admin to Staff' },
    { id: 'seed-status', at: '2026-11-28 15:10', by: 'Maya Brooks', action: 'Status changed', target: 'Sam Walsh (sam.walsh@demo)', detail: 'Active to Deactivated' },
    { id: 'seed-export', at: '2026-12-16 17:40', by: 'Priya Nair', action: 'Export', target: `campaigns_20261209-20261215.xlsx`, detail: `${weekCampaigns} campaigns, ${weekRows.length} daily rows` },
    { id: 'seed-invite', at: '2026-12-17 09:25', by: 'Maya Brooks', action: 'User invited', target: 'jordan.lee@demo', detail: 'Staff, expires Dec 24, 2026' },
  );
  changes.sort((a, b) => b.at.localeCompare(a.at));
  uploads.reverse();
  return { facts: new Map(facts), uploads, changes, users: SEED_USERS.map((u) => ({ ...u })) };
}

export function uploadDetail(e: Pick<UploadEntry, 'added' | 'replaced' | 'changed' | 'errors'>): string {
  const parts = [`${e.added} new`, `${e.replaced} replaced${e.replaced ? ` (${e.changed} changed)` : ''}`];
  if (e.errors) parts.push(`${e.errors} ${e.errors === 1 ? 'error' : 'errors'}`);
  return parts.join(', ');
}

export const rowLabel = (f: Pick<FactRow, 'channel' | 'date' | 'campaign'>) => {
  const d = new Date(`${f.date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${CHANNEL_NAME[f.channel]} · ${d} · ${f.campaign}`;
};
