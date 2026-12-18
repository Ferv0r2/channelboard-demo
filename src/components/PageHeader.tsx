import type { ReactNode } from 'react';
import { ArrowRight, Clock3, TriangleAlert } from 'lucide-react';
import type { Coverage } from '../domain/coverage';
import { CHANNEL_NAME, CHANNELS } from '../domain/types';
import { useReportControls } from '../report';
import { dates } from '../ui/format';
import { DateRangePicker } from './DateRangePicker';

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {children && <div className="page-head-r">{children}</div>}
    </header>
  );
}

export function AsOfChip({ coverage }: { coverage: Coverage }) {
  const lagging = coverage.lagging.length > 0;
  return (
    <span className={`asof ${lagging ? 'asof-lag' : ''}`} title="Last day every channel has reported">
      <Clock3 size={14} aria-hidden="true" />
      Data as of {dates.long(coverage.asOf)}
    </span>
  );
}

/** Date controls shared by Dashboard and Campaigns. */
export function ReportHeader({ title, subtitle, coverage }: { title: string; subtitle?: ReactNode; coverage: Coverage }) {
  const { selection, compare, setRange } = useReportControls();
  return (
    <PageHeader title={title} subtitle={subtitle}>
      <AsOfChip coverage={coverage} />
      <DateRangePicker coverage={coverage} selection={selection} compare={compare} onChange={setRange} />
    </PageHeader>
  );
}

const list = (items: string[]) => (items.length < 3 ? items.join(' and ') : `${items.slice(0, -1).join(', ')}, and ${items.at(-1)}`);

export function LagBanner({ coverage }: { coverage: Coverage }) {
  if (!coverage.lagging.length) return null;
  const missing = coverage.lagging.map(
    (l) => `${CHANNEL_NAME[l.channel]} has no data for ${l.missingFrom === l.missingTo ? dates.long(l.missingFrom) : dates.range(l.missingFrom, l.missingTo)}`,
  );
  const complete = CHANNELS.filter((c) => coverage.spans[c]?.last === coverage.latest).map((c) => CHANNEL_NAME[c]);
  return (
    <div className="banner" role="status">
      <TriangleAlert size={16} aria-hidden="true" />
      <p>
        <b>{missing.join('. ')}.</b> Reports run to {dates.long(coverage.asOf)}, the last day all channels have reported. {list(complete)} {complete.length === 1 ? 'has' : 'have'} data through {dates.long(coverage.latest)}.
      </p>
      <a href="#/upload" className="banner-link">
        Upload data <ArrowRight size={14} />
      </a>
    </div>
  );
}
