import { parseCsv } from './csv';
import { toISODate } from './dates';
import { CHANNEL_NAME, type Channel, type ISODate, type Totals } from './types';

export interface ParsedRow extends Totals {
  date: ISODate;
  campaign: string;
  line: number;
}

export interface ColumnMapping {
  source: string;
  /** `null` when the column is read but not stored. */
  target: string | null;
  transform: string;
}

export type SkipKind = 'Title line' | 'Period line' | 'Total row';
export interface SkippedLine {
  line: number;
  kind: SkipKind;
  text: string;
}

export interface RowError {
  line: number;
  message: string;
}

export interface ParsedExport {
  ok: true;
  channel: Channel;
  format: string;
  headerLine: number;
  mapping: ColumnMapping[];
  rows: ParsedRow[];
  errors: RowError[];
  skipped: SkippedLine[];
}

export type ParseOutcome = ParsedExport | { ok: false; error: string };

/** Header cells are matched after lowercasing and dropping whitespace. */
type HeaderName = string | readonly string[] | RegExp;
type Cell = (name: HeaderName) => string;

interface ExportFormat {
  channel: Channel;
  label: string;
  known: HeaderName[];
  required: HeaderName[];
  mapping: ColumnMapping[];
  /** A message here rejects the whole file. */
  checkHeader?: (header: string[]) => string | undefined;
  readRow: (cell: Cell) => Omit<ParsedRow, 'line'>;
}

/** Thrown for a problem in one row. The row is reported with its line number and not applied. */
class RowProblem extends Error {}

const SEARCH_TAX_RATE = 0.1;

const norm = (s: string) => s.replace(/^﻿/, '').replace(/\s+/g, '').toLowerCase();

function findColumn(cells: readonly string[], name: HeaderName): number {
  if (name instanceof RegExp) return cells.findIndex((c) => name.test(norm(c)));
  const names = typeof name === 'string' ? [name] : name;
  return cells.findIndex((c) => names.some((n) => norm(c) === norm(n)));
}

export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

function readNumber(raw: string, column: string, opts: { integer?: boolean; money?: boolean } = {}): number {
  const text = raw.trim();
  if (text === '' || text === '--') return 0;
  let plain = text.replace(/,/g, '');
  if (opts.money) plain = plain.replace(/^\$/, '');
  if (!/^\d+(\.\d+)?$/.test(plain)) throw new RowProblem(`${column}: can't read "${text}" as a number`);
  const value = Number(plain);
  if (opts.integer && !Number.isInteger(value)) throw new RowProblem(`${column}: expected a whole number, got "${text}"`);
  return value;
}

function readDate(raw: string, column: string, style: 'us' | 'iso'): ISODate {
  const text = raw.trim();
  const m = style === 'us' ? text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) : text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = m && (style === 'us' ? toISODate(+m[3]!, +m[1]!, +m[2]!) : toISODate(+m[1]!, +m[2]!, +m[3]!));
  if (!date) {
    const expected = style === 'us' ? 'MM/DD/YYYY' : 'YYYY-MM-DD';
    throw new RowProblem(`${column}: can't read "${text || 'blank'}" as a date (expected ${expected})`);
  }
  return date;
}

const SOCIAL_SPEND = /^spend\(/;
const TOTAL_ROW = /^total\s*:/i;

const FORMATS: ExportFormat[] = [
  {
    channel: 'search',
    label: 'Search Ads daily campaign report',
    known: ['Day', 'Campaign type', 'Campaign', 'Impressions', 'Clicks', 'CTR (%)', 'Avg. CPC (incl. tax)', 'Cost (incl. tax)', ['Total conversions', 'Conversions'], ['Total conv. value', 'Conv. value']],
    required: ['Day', 'Campaign', 'Impressions', 'Clicks', 'Cost (incl. tax)', ['Total conversions', 'Conversions']],
    mapping: [
      { source: 'Day', target: 'Date', transform: 'MM/DD/YYYY to a calendar date' },
      { source: 'Campaign', target: 'Campaign', transform: 'As is' },
      { source: 'Impressions', target: 'Impressions', transform: 'Strip thousands separators' },
      { source: 'Clicks', target: 'Clicks', transform: 'Strip thousands separators' },
      { source: 'Cost (incl. tax)', target: 'Spend', transform: 'Strip "$", divide by 1.10, round to cents' },
      { source: 'Total conversions', target: 'Conversions', transform: 'As is; legacy header "Conversions" accepted' },
      { source: 'Total conv. value', target: 'Revenue', transform: 'Strip "$" and separators; no tax adjustment' },
      { source: 'Campaign type, CTR (%), Avg. CPC (incl. tax)', target: null, transform: 'Ratios are recomputed from totals' },
    ],
    readRow: (cell) => ({
      date: readDate(cell('Day'), 'Day', 'us'),
      campaign: cell('Campaign'),
      impressions: readNumber(cell('Impressions'), 'Impressions', { integer: true }),
      clicks: readNumber(cell('Clicks'), 'Clicks', { integer: true }),
      spend: round2(readNumber(cell('Cost (incl. tax)'), 'Cost (incl. tax)', { money: true }) / (1 + SEARCH_TAX_RATE)),
      conversions: readNumber(cell(['Total conversions', 'Conversions']), 'Total conversions'),
      revenue: readNumber(cell(['Total conv. value', 'Conv. value']), 'Total conv. value', { money: true }),
    }),
  },
  {
    channel: 'social',
    label: 'Social Ads manager export',
    known: ['Report start', 'Report end', 'Campaign name', 'Attribution window', 'Result type', 'Results', 'Reach', 'Impressions', 'Link clicks', 'Cost per result', SOCIAL_SPEND, 'Purchase value'],
    required: ['Report start', 'Campaign name', 'Result type', 'Results', 'Impressions', 'Link clicks', SOCIAL_SPEND],
    mapping: [
      { source: 'Report start', target: 'Date', transform: 'YYYY-MM-DD; must equal Report end' },
      { source: 'Campaign name', target: 'Campaign', transform: 'As is' },
      { source: 'Impressions', target: 'Impressions', transform: 'As is' },
      { source: 'Link clicks', target: 'Clicks', transform: 'Link clicks only' },
      { source: 'Spend (USD)', target: 'Spend', transform: 'As is; file rejected unless the currency is USD' },
      { source: 'Results', target: 'Conversions', transform: 'Only where Result type is "Website purchases"; blank is 0' },
      { source: 'Purchase value', target: 'Revenue', transform: 'Only where Result type is "Website purchases"; blank is 0' },
      { source: 'Report end, Attribution window, Result type, Reach, Cost per result', target: null, transform: 'Checked or ignored' },
    ],
    checkHeader(header) {
      const spend = header[findColumn(header, SOCIAL_SPEND)] ?? '';
      const currency = norm(spend).match(/\((\w+)\)/)?.[1];
      if (currency && currency !== 'usd') {
        return `Spend is reported in ${currency.toUpperCase()}. Only USD ad accounts can be merged into this report.`;
      }
    },
    readRow(cell) {
      const date = readDate(cell('Report start'), 'Report start', 'iso');
      const end = cell('Report end').trim();
      if (end && readDate(end, 'Report end', 'iso') !== date) {
        throw new RowProblem(`Not a daily row (${cell('Report start').trim()} to ${end})`);
      }
      const isPurchase = cell('Result type').trim() === 'Website purchases';
      const results = readNumber(cell('Results'), 'Results');
      return {
        date,
        campaign: cell('Campaign name'),
        impressions: readNumber(cell('Impressions'), 'Impressions', { integer: true }),
        clicks: readNumber(cell('Link clicks'), 'Link clicks', { integer: true }),
        spend: round2(readNumber(cell(SOCIAL_SPEND), 'Spend (USD)')),
        conversions: isPurchase ? results : 0,
        revenue: isPurchase ? readNumber(cell('Purchase value'), 'Purchase value') : 0,
      };
    },
  },
  {
    channel: 'video',
    label: 'Video Ads campaign report',
    known: ['Day', 'Campaign status', 'Campaign', 'Currency code', 'Impressions', 'Clicks', 'CTR', 'Avg. CPC', 'Cost', 'Conversions', 'Cost / conv.', 'Conv. value'],
    required: ['Day', 'Campaign', 'Currency code', 'Impressions', 'Clicks', 'Cost', 'Conversions'],
    mapping: [
      { source: 'Day', target: 'Date', transform: 'YYYY-MM-DD' },
      { source: 'Campaign', target: 'Campaign', transform: 'As is' },
      { source: 'Impressions', target: 'Impressions', transform: 'Strip quotes and separators' },
      { source: 'Clicks', target: 'Clicks', transform: 'Strip quotes and separators' },
      { source: 'Cost', target: 'Spend', transform: 'As is; " --" is 0' },
      { source: 'Conversions', target: 'Conversions', transform: 'Fractional values kept' },
      { source: 'Conv. value', target: 'Revenue', transform: 'Strip quotes and separators; cents kept' },
      { source: 'Currency code', target: null, transform: 'Row rejected unless USD' },
      { source: 'Campaign status, CTR, Avg. CPC, Cost / conv.', target: null, transform: 'Ignored' },
    ],
    readRow(cell) {
      const currency = cell('Currency code').trim();
      if (currency && currency !== 'USD') throw new RowProblem(`Currency code is ${currency}, expected USD`);
      return {
        date: readDate(cell('Day'), 'Day', 'iso'),
        campaign: cell('Campaign'),
        impressions: readNumber(cell('Impressions'), 'Impressions', { integer: true }),
        clicks: readNumber(cell('Clicks'), 'Clicks', { integer: true }),
        spend: round2(readNumber(cell('Cost'), 'Cost')),
        conversions: readNumber(cell('Conversions'), 'Conversions'),
        revenue: readNumber(cell('Conv. value'), 'Conv. value'),
      };
    },
  },
];

const HEADER_SEARCH_DEPTH = 10;

/** Detect the channel from the header row, then read every data row. */
export function parseExport(text: string): ParseOutcome {
  const records = parseCsv(text);
  let nearest: { format: ExportFormat; score: number } | null = null;
  for (let i = 0; i < Math.min(records.length, HEADER_SEARCH_DEPTH); i++) {
    const cells = records[i]!.cells;
    for (const format of FORMATS) {
      if (format.required.every((h) => findColumn(cells, h) >= 0)) return readWith(format, records, i);
      const score = format.known.filter((h) => findColumn(cells, h) >= 0).length;
      if (score > (nearest?.score ?? 0)) nearest = { format, score };
    }
  }
  return {
    ok: false,
    error: nearest
      ? `Couldn't recognize this file. Closest match is ${CHANNEL_NAME[nearest.format.channel]} (${nearest.score} of ${nearest.format.known.length} headers).`
      : `Couldn't recognize this file. No known header row in the first ${HEADER_SEARCH_DEPTH} lines.`,
  };
}

function readWith(format: ExportFormat, records: ReturnType<typeof parseCsv>, headerIndex: number): ParseOutcome {
  const header = records[headerIndex]!.cells;
  const rejection = format.checkHeader?.(header);
  if (rejection) return { ok: false, error: rejection };

  const columns = new Map<HeaderName, number>();
  const column = (name: HeaderName) => {
    if (!columns.has(name)) columns.set(name, findColumn(header, name));
    return columns.get(name)!;
  };

  const skipped: SkippedLine[] = records
    .slice(0, headerIndex)
    .filter((r) => r.cells.some((c) => c.trim()))
    .map((r, i) => ({ line: r.line, kind: i === 0 ? 'Title line' : 'Period line', text: r.cells.join(',') }));
  const rows: ParsedRow[] = [];
  const errors: RowError[] = [];

  for (const { cells, line } of records.slice(headerIndex + 1)) {
    if (!cells.some((c) => c.trim())) continue;
    if (cells.some((c) => TOTAL_ROW.test(c.trim()))) {
      skipped.push({ line, kind: 'Total row', text: cells.join(',') });
      continue;
    }
    try {
      if (cells.length < header.length) {
        throw new RowProblem(`Row has ${cells.length} of ${header.length} columns`);
      }
      const values = format.readRow((name) => {
        const j = column(name);
        return j < 0 ? '' : (cells[j] ?? '');
      });
      const campaign = values.campaign.trim();
      if (!campaign) throw new RowProblem('Campaign name is blank');
      rows.push({ ...values, campaign, line });
    } catch (e) {
      if (!(e instanceof RowProblem)) throw e;
      errors.push({ line, message: e.message });
    }
  }

  return {
    ok: true,
    channel: format.channel,
    format: format.label,
    headerLine: records[headerIndex]!.line,
    mapping: format.mapping,
    rows,
    errors,
    skipped,
  };
}
