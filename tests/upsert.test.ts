import { describe, expect, it } from 'vitest';
import { applyUpsert, changedRows, planUpsert } from '../src/domain/upsert';
import type { ParsedRow } from '../src/domain/parsers';
import type { ISODate } from '../src/domain/types';
import { buildSeed } from '../src/demo/seed';
import { parseSample } from './helpers';

const row = (date: string, campaign: string, conversions: number, line = 1): ParsedRow => ({
  date: date as ISODate, campaign, impressions: 100, clicks: 10, spend: 20, conversions, revenue: conversions * 50, line,
});

describe('planUpsert', () => {
  it('splits rows into new, replaced, and replaced with changed values', () => {
    const table = applyUpsert(new Map(), planUpsert(new Map(), 'search', [row('2026-12-01', 'A', 1), row('2026-12-01', 'B', 2)]));
    const plan = planUpsert(table, 'search', [row('2026-12-01', 'A', 1), row('2026-12-01', 'B', 3), row('2026-12-02', 'A', 1)]);
    expect(plan.added.map((r) => `${r.date} ${r.campaign}`)).toEqual(['2026-12-02 A']);
    expect(plan.replaced).toHaveLength(2);
    expect(changedRows(plan)).toEqual([
      { before: expect.objectContaining({ campaign: 'B', conversions: 2 }), after: expect.objectContaining({ campaign: 'B', conversions: 3 }), changed: ['conversions', 'revenue'] },
    ]);
  });

  it('keys on channel too: the same campaign name on another channel is new', () => {
    const table = applyUpsert(new Map(), planUpsert(new Map(), 'search', [row('2026-12-01', 'A', 1)]));
    expect(planUpsert(table, 'social', [row('2026-12-01', 'A', 1)]).added).toHaveLength(1);
  });

  it('lets the later row win when a file repeats a key', () => {
    const plan = planUpsert(new Map(), 'video', [row('2026-12-01', 'A', 1, 4), row('2026-12-01', 'A', 2, 9)]);
    expect(plan.added).toHaveLength(1);
    expect(plan.added[0]!.conversions).toBe(2);
  });

  it('is idempotent: applying the same file twice changes nothing the second time', () => {
    const seed = buildSeed();
    const sample = parseSample('video');
    const once = applyUpsert(seed.facts, planUpsert(seed.facts, 'video', sample.rows));
    const second = planUpsert(once, 'video', sample.rows);
    expect(second.added).toEqual([]);
    expect(changedRows(second)).toEqual([]);
    expect(applyUpsert(once, second)).toEqual(once);
  });
});

describe('sample files against the seeded workspace', () => {
  const seed = buildSeed();

  it.each([
    ['search', 8, 8, 'SR_Brand_Mobile'],
    ['social', 3, 4, '[Retarget] Cart Abandoners_7d'],
    ['video', 10, 5, 'US_AutoBid_Conv_2610'],
  ] as const)('%s: %i new, %i replaced, one late purchase changed', (id, added, replaced, campaign) => {
    const sample = parseSample(id);
    const plan = planUpsert(seed.facts, sample.channel, sample.rows);
    expect(plan.added).toHaveLength(added);
    expect(plan.replaced).toHaveLength(replaced);
    const changed = changedRows(plan);
    expect(changed).toHaveLength(1);
    expect(changed[0]!.after.campaign).toBe(campaign);
    expect(changed[0]!.changed).toEqual(['conversions', 'revenue']);
    expect(changed[0]!.after.conversions - changed[0]!.before.conversions).toBeCloseTo(1);
    expect(sample.errors).toHaveLength(1);
  });
});
