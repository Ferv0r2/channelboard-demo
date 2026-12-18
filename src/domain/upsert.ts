import type { ParsedRow } from './parsers';
import { TOTAL_KEYS, type Channel, type FactRow, type TotalKey } from './types';

/** Facts keyed by `date|channel|campaign`. A key holds at most one row. */
export type FactTable = ReadonlyMap<string, FactRow>;

export const factKey = (r: Pick<FactRow, 'date' | 'channel' | 'campaign'>) => `${r.date}|${r.channel}|${r.campaign}`;

export interface ReplacedRow {
  before: FactRow;
  after: FactRow;
  /** Empty when the new file carried the same numbers. */
  changed: TotalKey[];
}

export interface UpsertPlan {
  channel: Channel;
  added: FactRow[];
  replaced: ReplacedRow[];
}

export const changedRows = (plan: UpsertPlan) => plan.replaced.filter((r) => r.changed.length > 0);

export function toFact(channel: Channel, row: ParsedRow): FactRow {
  const { line: _line, ...rest } = row;
  return { ...rest, channel };
}

/**
 * Split an upload into new rows and replacements. A row whose key already
 * exists replaces it; the plan records which values differ. Applying the plan
 * twice gives the same table as applying it once.
 */
export function planUpsert(table: FactTable, channel: Channel, rows: readonly ParsedRow[]): UpsertPlan {
  // A key repeated inside one file: the later row wins.
  const incoming = new Map<string, FactRow>();
  for (const row of rows) {
    const fact = toFact(channel, row);
    incoming.set(factKey(fact), fact);
  }
  const added: FactRow[] = [];
  const replaced: ReplacedRow[] = [];
  for (const [key, after] of incoming) {
    const before = table.get(key);
    if (before) replaced.push({ before, after, changed: TOTAL_KEYS.filter((k) => before[k] !== after[k]) });
    else added.push(after);
  }
  return { channel, added, replaced };
}

export function applyUpsert(table: FactTable, plan: UpsertPlan): Map<string, FactRow> {
  const next = new Map(table);
  for (const row of plan.added) next.set(factKey(row), row);
  for (const { after } of plan.replaced) next.set(factKey(after), after);
  return next;
}
