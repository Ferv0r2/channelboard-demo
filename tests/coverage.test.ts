import { describe, expect, it } from 'vitest';
import { computeCoverage, hasData } from '../src/domain/coverage';
import { dailySeries } from '../src/domain/metrics';
import { applyUpsert, planUpsert } from '../src/domain/upsert';
import type { Channel, FactRow, ISODate } from '../src/domain/types';
import { buildSeed } from '../src/demo/seed';
import { parseSample } from './helpers';

const fact = (channel: Channel, date: string): FactRow => ({
  channel, date: date as ISODate, campaign: 'C', impressions: 1, clicks: 1, spend: 1, conversions: 0, revenue: 0,
});

describe('computeCoverage', () => {
  it('is null with no data', () => {
    expect(computeCoverage([])).toBeNull();
  });

  it('puts the data-as-of date at the last day every channel has reported', () => {
    const c = computeCoverage([fact('search', '2026-12-16'), fact('social', '2026-12-16'), fact('video', '2026-12-14'), fact('video', '2026-12-01')])!;
    expect(c.latest).toBe('2026-12-16');
    expect(c.asOf).toBe('2026-12-14');
    expect(c.lagging).toEqual([{ channel: 'video', missingFrom: '2026-12-15', missingTo: '2026-12-16' }]);
    expect(hasData(c, 'video', '2026-12-15' as ISODate)).toBe(false);
    expect(hasData(c, 'search', '2026-12-16' as ISODate)).toBe(true);
  });

  it('ignores a channel with no rows at all', () => {
    const c = computeCoverage([fact('search', '2026-12-16'), fact('social', '2026-12-15')])!;
    expect(c.asOf).toBe('2026-12-15');
    expect(c.spans.video).toBeUndefined();
  });
});

describe('data-as-of in the seeded workspace', () => {
  const seed = buildSeed();

  it('starts with Video Ads one day behind', () => {
    const c = computeCoverage(seed.facts.values())!;
    expect(c.asOf).toBe('2026-12-15');
    expect(c.latest).toBe('2026-12-16');
    expect(c.lagging).toEqual([{ channel: 'video', missingFrom: '2026-12-16', missingTo: '2026-12-16' }]);
  });

  it('marks the lagging day as partial in the daily series', () => {
    const c = computeCoverage(seed.facts.values())!;
    const days = dailySeries([...seed.facts.values()], { from: '2026-12-15' as ISODate, to: '2026-12-16' as ISODate }, ['search', 'video'], c);
    expect(days.map((d) => [d.date, d.missing, d.empty])).toEqual([
      ['2026-12-15', [], false],
      ['2026-12-16', ['video'], false],
    ]);
    const videoOnly = dailySeries([...seed.facts.values()], { from: '2026-12-16' as ISODate, to: '2026-12-16' as ISODate }, ['video'], c);
    expect(videoOnly[0]!.empty).toBe(true);
    expect(videoOnly[0]!.values.spend).toBeNaN();
  });

  it('moves to Dec 17 and clears the lag once all three samples are applied', () => {
    let facts = seed.facts;
    for (const id of ['search', 'social', 'video'] as const) {
      const p = parseSample(id);
      facts = applyUpsert(facts, planUpsert(facts, p.channel, p.rows));
    }
    const c = computeCoverage(facts.values())!;
    expect(c.asOf).toBe('2026-12-17');
    expect(c.lagging).toEqual([]);
  });
});
