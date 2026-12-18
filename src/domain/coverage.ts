import { addDays, maxDate, minDate } from './dates';
import { CHANNELS, type Channel, type FactRow, type ISODate } from './types';

export interface ChannelSpan {
  first: ISODate;
  last: ISODate;
}

export interface LaggingChannel {
  channel: Channel;
  /** First and last day this channel is missing, up to the latest day any channel has. */
  missingFrom: ISODate;
  missingTo: ISODate;
}

export interface Coverage {
  spans: Partial<Record<Channel, ChannelSpan>>;
  earliest: ISODate;
  /** Latest day any channel has data for. */
  latest: ISODate;
  /** Data-as-of date: the latest day every channel with data has reported. */
  asOf: ISODate;
  lagging: LaggingChannel[];
}

/** `null` when there are no rows at all. */
export function computeCoverage(rows: Iterable<FactRow>): Coverage | null {
  const spans: Partial<Record<Channel, ChannelSpan>> = {};
  for (const r of rows) {
    const s = spans[r.channel];
    spans[r.channel] = s ? { first: minDate(s.first, r.date), last: maxDate(s.last, r.date) } : { first: r.date, last: r.date };
  }
  const present = CHANNELS.filter((c) => spans[c]);
  if (!present.length) return null;
  const lasts = present.map((c) => spans[c]!.last);
  const latest = lasts.reduce(maxDate);
  const asOf = lasts.reduce(minDate);
  const earliest = present.map((c) => spans[c]!.first).reduce(minDate);
  const lagging = present
    .filter((c) => spans[c]!.last < latest)
    .map((c) => ({ channel: c, missingFrom: addDays(spans[c]!.last, 1), missingTo: latest }));
  return { spans, earliest, latest, asOf, lagging };
}

export function hasData(coverage: Coverage, channel: Channel, date: ISODate): boolean {
  const s = coverage.spans[channel];
  return !!s && date >= s.first && date <= s.last;
}
