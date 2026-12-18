import { describe, expect, it } from 'vitest';
import { decodeBytes, parseCsv } from '../src/domain/csv';
import { parseExport } from '../src/domain/parsers';
import { parseSample, sampleText } from './helpers';

describe('Search Ads parser', () => {
  const p = parseSample('search');

  it('detects the channel and skips the title line above the header', () => {
    expect(p.channel).toBe('search');
    expect(p.headerLine).toBe(2);
    expect(p.skipped).toEqual([{ line: 1, kind: 'Title line', text: 'Daily campaign performance (12/16/2026 - 12/17/2026),northpine-outfitters' }]);
  });

  it('reads quoted values with "$" and thousands separators, and removes the 10% tax from cost', () => {
    const row = p.rows.find((r) => r.campaign === 'SR_Brand_Desktop' && r.date === '2026-12-16')!;
    // Source: "2,503","159",...,"$109.33","12","$1,403.77"
    expect(row).toMatchObject({ impressions: 2503, clicks: 159, spend: 99.39, conversions: 12, revenue: 1403.77, line: 3 });
  });

  it('reports the stray note row as an error with its line number', () => {
    expect(p.errors).toEqual([
      { line: 19, message: 'Day: can\'t read "Note: recheck Dec 17 numbers before the weekly report" as a date (expected MM/DD/YYYY)' },
    ]);
    expect(p.rows).toHaveLength(16);
    expect(new Set(p.rows.map((r) => r.date))).toEqual(new Set(['2026-12-16', '2026-12-17']));
  });

  it('accepts the legacy "Conversions" header', () => {
    const legacy = sampleText('search').replace('"Total conversions"', '"Conversions"');
    const result = parseExport(legacy);
    expect(result.ok && result.rows.length).toBe(16);
  });
});

describe('Social Ads parser', () => {
  const p = parseSample('social');

  it('counts conversions and revenue only for "Website purchases" rows', () => {
    const traffic = p.rows.find((r) => r.campaign === '[Traffic] New Audiences_Interests' && r.date === '2026-12-17')!;
    expect(traffic.conversions).toBe(0);
    expect(traffic.revenue).toBe(0);
    expect(traffic.clicks).toBeGreaterThan(0);
    const winter = p.rows.find((r) => r.campaign === '[Conv] Winter Clearance_Auto' && r.date === '2026-12-17')!;
    expect(winter).toMatchObject({ conversions: 13, spend: 367.13, revenue: 1500.4 });
  });

  it('rejects the hand-edited spend cell as a row error and keeps the rest', () => {
    expect(p.errors).toEqual([{ line: 2, message: 'Spend (USD): can\'t read "pending" as a number' }]);
    expect(p.rows).toHaveLength(7);
  });

  it('rejects a row that spans more than one day', () => {
    const text = sampleText('social').replace(/\n2026-12-17,2026-12-17,"\[Conv\] Winter/, '\n2026-12-17,2026-12-18,"[Conv] Winter');
    const result = parseExport(text);
    expect(result.ok && result.errors.map((e) => e.message)).toContain('Not a daily row (2026-12-17 to 2026-12-18)');
  });

  it('rejects the whole file when spend is not in USD', () => {
    expect(parseExport(sampleText('social-eur'))).toEqual({
      ok: false,
      error: 'Spend is reported in EUR. Only USD ad accounts can be merged into this report.',
    });
  });
});

describe('Video Ads parser', () => {
  const p = parseSample('video');

  it('skips the two title lines and every total row', () => {
    expect(p.headerLine).toBe(3);
    expect(p.skipped.filter((s) => s.kind !== 'Total row').map((s) => s.kind)).toEqual(['Title line', 'Period line']);
    const totals = p.skipped.filter((s) => s.kind === 'Total row');
    expect(totals).toHaveLength(1 + 3 + 1 + 3 + 3 + 3);
    expect(totals.every((t) => /Total: /.test(t.text))).toBe(true);
  });

  it('keeps fractional conversions and reads quoted thousands', () => {
    const row = p.rows.find((r) => r.campaign === 'VID_Brand_15s' && r.date === '2026-12-15')!;
    expect(row).toMatchObject({ impressions: 173470, clicks: 814, spend: 145.47, conversions: 1.69, revenue: 203.58 });
  });

  it('reads " --" as zero and flags the note row', () => {
    const csv = ['Day,Campaign status,Campaign,Currency code,Impressions,Clicks,CTR,Avg. CPC,Cost,Conversions,Cost / conv.,Conv. value', '2026-12-15,Paused,VID_X,USD,0,0, --, --, --,0.00, --,0.00'].join('\n');
    const result = parseExport(csv);
    expect(result.ok && result.rows[0]).toMatchObject({ impressions: 0, spend: 0, conversions: 0 });
    expect(p.errors).toEqual([{ line: 33, message: 'Day: can\'t read "Note: confirm Dec 16 spend with the channel rep" as a date (expected YYYY-MM-DD)' }]);
  });

  it('rejects a row in another currency', () => {
    const text = sampleText('video').replace('2026-12-15,Enabled,VID_Brand_15s,USD', '2026-12-15,Enabled,VID_Brand_15s,CAD');
    const result = parseExport(text);
    expect(result.ok && result.errors[0]).toEqual({ line: 4, message: 'Currency code is CAD, expected USD' });
  });
});

describe('format detection and decoding', () => {
  it('names the closest format when a required header is missing', () => {
    const result = parseExport('Day,Campaign,Impressions,Clicks\n2026-12-01,A,1,1\n');
    expect(result).toEqual({ ok: false, error: "Couldn't recognize this file. Closest match is Search Ads (4 of 10 headers)." });
  });

  it('reads tab-separated UTF-16 text the way spreadsheets save it', () => {
    const text = 'Day\tCampaign\n2026-12-01\t"Multi\nline"\n';
    const bytes = new Uint8Array([0xff, 0xfe, ...new Uint8Array(new Uint16Array([...text].map((c) => c.charCodeAt(0))).buffer)]);
    const decoded = decodeBytes(bytes);
    expect(decoded.encoding).toBe('UTF-16LE');
    expect(parseCsv(decoded.text)).toEqual([
      { cells: ['Day', 'Campaign'], line: 1 },
      { cells: ['2026-12-01', 'Multi\nline'], line: 2 },
    ]);
  });
});
