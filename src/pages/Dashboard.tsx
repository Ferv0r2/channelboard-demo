import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, Minus, Table2 } from 'lucide-react';
import { campaignSummaries, dailySeries, derive, sumRows, type Derived, type MetricKey } from '../domain/metrics';
import { CHANNEL_NAME, CHANNELS, type Channel } from '../domain/types';
import { HOLIDAYS } from '../demo/simulate';
import { LagBanner, ReportHeader } from '../components/PageHeader';
import { Sparkline, TrendChart } from '../components/TrendChart';
import { Card, ChannelDot, ChannelLabel, EmptyState, InfoTip } from '../components/ui';
import { useReportControls } from '../report';
import { useWorkspace } from '../state';
import { dates, fmt } from '../ui/format';
import { KPI_ORDER, METRICS, change } from '../ui/metricMeta';
import { previousRange, resolveRange } from '../ui/range';
import type { Coverage } from '../domain/coverage';

export function Dashboard() {
  const { rows, coverage } = useWorkspace();
  if (!coverage) {
    return (
      <>
        <header className="page-head">
          <h1>Dashboard</h1>
        </header>
        <Card>
          <EmptyState icon={<BarChart3 size={22} />} title="No data yet" action={<a className="btn btn-primary" href="#/upload">Upload a channel export</a>}>
            Upload a Search, Social, or Video Ads export to start the report.
          </EmptyState>
        </Card>
      </>
    );
  }
  return <DashboardBody rows={rows} coverage={coverage} />;
}

function DashboardBody({ rows, coverage }: { rows: ReturnType<typeof useWorkspace>['rows']; coverage: Coverage }) {
  const { selection, compare, channels, setChannels } = useReportControls();
  const [chartKeys, setChartKeys] = useState<MetricKey[]>(['spend', 'roas']);
  const [asTable, setAsTable] = useState(false);

  const range = resolveRange(selection, coverage);
  const prevRange = compare ? previousRange(range, coverage) : null;

  const model = useMemo(() => {
    const covered = channels.filter((c) => (coverage.spans[c]?.first ?? '9') <= range.to && (coverage.spans[c]?.last ?? '0') >= range.from);
    const current = derive(sumRows(rows, range, channels));
    const previous = prevRange ? derive(sumRows(rows, prevRange, channels)) : null;
    const daily = dailySeries(rows, range, channels, coverage);
    const byChannel = channels.map((c) => ({ channel: c, values: derive(sumRows(rows, range, [c])), covered: covered.includes(c) }));
    const prevCampaigns = prevRange ? new Map(campaignSummaries(rows, prevRange, channels, coverage).map((s) => [`${s.channel}|${s.campaign}`, s])) : null;
    const top = campaignSummaries(rows, range, channels, coverage)
      .filter((s) => s.spend > 0)
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 6)
      .map((s) => ({ ...s, previous: prevCampaigns?.get(`${s.channel}|${s.campaign}`) ?? null }));
    return { covered, current, previous, daily, byChannel, top };
  }, [rows, coverage, channels, range.from, range.to, prevRange?.from, prevRange?.to]);

  const noData = model.covered.length === 0;
  const toggleChart = (k: MetricKey) =>
    setChartKeys((keys) => (keys.includes(k) ? (keys.length > 1 ? keys.filter((x) => x !== k) : keys) : [keys[0]!, k].slice(-2)));
  // From "All", a click isolates one channel. After that, clicks add or remove.
  const pickChannel = (c: Channel) => {
    if (channels.length === CHANNELS.length) setChannels([c]);
    else if (!channels.includes(c)) setChannels(CHANNELS.filter((x) => x === c || channels.includes(x)));
    else if (channels.length > 1) setChannels(channels.filter((x) => x !== c));
  };
  const hasPartial = model.daily.some((d) => d.missing.length > 0 && !d.empty);

  return (
    <>
      <ReportHeader title="Dashboard" subtitle={`Northpine Outfitters · ${channels.length === 3 ? 'All channels' : channels.map((c) => CHANNEL_NAME[c]).join(', ')}`} coverage={coverage} />
      <LagBanner coverage={coverage} />

      <div className="filter-row">
        <div className="seg" role="group" aria-label="Channels">
          <button type="button" aria-pressed={channels.length === 3} onClick={() => setChannels([...CHANNELS])}>
            All channels
          </button>
          {CHANNELS.map((c) => (
            <button key={c} type="button" aria-pressed={channels.includes(c) && channels.length < 3} onClick={() => pickChannel(c)}>
              <ChannelDot channel={c} />
              {CHANNEL_NAME[c]}
            </button>
          ))}
        </div>
        <p className="meta">
          {dates.range(range.from, range.to)}
          {compare && (prevRange ? <> · vs {dates.range(prevRange.from, prevRange.to)}</> : <> · no earlier data to compare</>)}
        </p>
      </div>

      <div className="kpis">
        {KPI_ORDER.map((k) => {
          const slot = chartKeys.indexOf(k);
          return (
            <Kpi
              key={k}
              metric={k}
              value={noData ? NaN : model.current[k]}
              previous={model.previous && !noData ? model.previous[k] : null}
              compare={compare}
              spark={model.daily.map((d) => d.values[k])}
              slot={slot}
              onToggle={() => toggleChart(k)}
            />
          );
        })}
      </div>

      <Card
        className="trend-card"
        title="Daily trend"
        actions={
          <>
            <div className="legend">
              {chartKeys.map((k, i) => (
                <span key={k} className={`legend-item slot-${i}`}>
                  <i />
                  {METRICS[k].label}
                </span>
              ))}
              {hasPartial && (
                <span className="legend-item legend-partial">
                  <i />
                  Incomplete day
                </span>
              )}
            </div>
            <div className="seg seg-sm" role="group" aria-label="View">
              <button type="button" aria-pressed={!asTable} onClick={() => setAsTable(false)} aria-label="Chart">
                <BarChart3 size={14} />
              </button>
              <button type="button" aria-pressed={asTable} onClick={() => setAsTable(true)} aria-label="Table">
                <Table2 size={14} />
              </button>
            </div>
          </>
        }
      >
        {noData ? (
          <EmptyState icon={<BarChart3 size={22} />} title="No data for this range">
            The selected channels have not reported anything between {dates.short(range.from)} and {dates.short(range.to)}.
          </EmptyState>
        ) : model.daily.length < 2 ? (
          <EmptyState icon={<BarChart3 size={22} />} title="Pick two days or more">
            A single day has no trend. Try Last 7 days.
          </EmptyState>
        ) : asTable ? (
          <TrendTable daily={model.daily} metrics={chartKeys} />
        ) : (
          <TrendChart points={model.daily} metrics={chartKeys} />
        )}
      </Card>

      <ChannelBreakdown rows={model.byChannel} total={model.current} noData={noData} />
      <TopCampaigns top={model.top} compare={compare && !!prevRange} />
    </>
  );
}

function Delta({ metric, current, previous }: { metric: MetricKey; current: number; previous: number }) {
  const c = change(current, previous);
  if (c === null) return <span className="delta">–</span>;
  const better = METRICS[metric].better;
  const flat = Math.abs(c) < 0.0005;
  const good = better === null || flat ? null : (c > 0) === (better === 'up');
  const Icon = flat ? Minus : c > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`delta ${good === true ? 'delta-good' : good === false ? 'delta-bad' : ''}`}>
      <Icon size={13} aria-hidden="true" />
      {Math.abs(c * 100).toFixed(1)}%
    </span>
  );
}

function Kpi({ metric, value, previous, compare, spark, slot, onToggle }: {
  metric: MetricKey;
  value: number;
  previous: number | null;
  compare: boolean;
  spark: number[];
  slot: number;
  onToggle: () => void;
}) {
  const m = METRICS[metric];
  return (
    <button type="button" className={`kpi ${slot >= 0 ? `kpi-on slot-${slot}` : ''}`} aria-pressed={slot >= 0} aria-description={`${m.info} Toggles this metric in the daily trend.`} onClick={onToggle}>
      <span className="kpi-label">
        {m.label}
        <InfoTip text={m.info} />
      </span>
      <span className="kpi-value">{m.format(value)}</span>
      <span className="kpi-foot">
        {compare && previous !== null ? (
          <>
            <Delta metric={metric} current={value} previous={previous} />
            <span className="kpi-prev">vs {m.format(previous)}</span>
          </>
        ) : (
          <span className="kpi-prev">{compare ? 'No previous period' : ' '}</span>
        )}
      </span>
      <Sparkline values={spark} active={slot >= 0} />
    </button>
  );
}

function TrendTable({ daily, metrics }: { daily: ReturnType<typeof dailySeries>; metrics: MetricKey[] }) {
  return (
    <div className="table-wrap table-scroll" style={{ maxHeight: 360 }}>
      <table className="table">
        <thead>
          <tr>
            <th>Date</th>
            {metrics.map((k) => (
              <th key={k} className="num">
                {METRICS[k].label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...daily].reverse().map((d) => (
            <tr key={d.date}>
              <td>
                {dates.weekday(d.date)}, {dates.long(d.date)}
                {HOLIDAYS[d.date] && <span className="faint"> · {HOLIDAYS[d.date]}</span>}
                {d.missing.length > 0 && <span className="warn-text"> · missing {d.missing.map((c) => CHANNEL_NAME[c]).join(', ')}</span>}
              </td>
              {metrics.map((k) => (
                <td key={k} className="num">
                  {METRICS[k].format(d.values[k])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const BREAKDOWN: MetricKey[] = ['impressions', 'clicks', 'ctr', 'cpc', 'conversions', 'cvr', 'cpa', 'revenue', 'roas'];

function ChannelBreakdown({ rows, total, noData }: { rows: { channel: Channel; values: Derived; covered: boolean }[]; total: Derived; noData: boolean }) {
  return (
    <Card title="By channel" actions={<span className="meta">Spend net of tax</span>}>
      {!noData && total.spend > 0 && (
        <div className="share-bar" aria-label="Share of spend">
          {rows.map((r) =>
            r.values.spend > 0 ? (
              <span key={r.channel} className={`share-seg ch-${r.channel}`} style={{ flexGrow: r.values.spend }} title={`${CHANNEL_NAME[r.channel]} ${fmt.pct(r.values.spend / total.spend, 1)}`} />
            ) : null,
          )}
        </div>
      )}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Channel</th>
              <th className="num">Spend</th>
              <th className="num">Share</th>
              {BREAKDOWN.map((k) => (
                <th key={k} className="num">
                  {METRICS[k].label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.channel}>
                <td>
                  <ChannelLabel channel={r.channel} />
                </td>
                {r.covered ? (
                  <>
                    <td className="num strong">{fmt.usd(r.values.spend)}</td>
                    <td className="num">{total.spend ? fmt.pct(r.values.spend / total.spend, 1) : '–'}</td>
                    {BREAKDOWN.map((k) => (
                      <td key={k} className="num">
                        {METRICS[k].format(r.values[k])}
                      </td>
                    ))}
                  </>
                ) : (
                  <td className="faint" colSpan={BREAKDOWN.length + 2}>
                    No data in this range
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              <td className="num">{fmt.usd(noData ? NaN : total.spend)}</td>
              <td className="num">{noData ? '–' : '100%'}</td>
              {BREAKDOWN.map((k) => (
                <td key={k} className="num">
                  {METRICS[k].format(noData ? NaN : total[k])}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}

function TopCampaigns({ top, compare }: { top: (ReturnType<typeof campaignSummaries>[number] & { previous: Derived | null })[]; compare: boolean }) {
  const max = Math.max(1, ...top.map((t) => t.spend));
  return (
    <Card
      title="Top campaigns by spend"
      actions={
        <a className="link" href="#/campaigns">
          All campaigns <ArrowRight size={14} />
        </a>
      }
    >
      {top.length === 0 ? (
        <EmptyState icon={<BarChart3 size={22} />} title="No campaign spent money in this range" />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Campaign</th>
                <th className="num">Spend</th>
                {compare && <th className="num">vs previous</th>}
                <th className="num">Conversions</th>
                <th className="num">CPA</th>
                <th className="num">Revenue</th>
                <th className="num">ROAS</th>
              </tr>
            </thead>
            <tbody>
              {top.map((t, i) => (
                <tr key={`${t.channel}|${t.campaign}`}>
                  <td>
                    <div className="camp-cell">
                      <span className="rank">{i + 1}</span>
                      <div>
                        <div className="camp-name">{t.campaign}</div>
                        <div className="camp-sub">
                          <ChannelDot channel={t.channel} />
                          {CHANNEL_NAME[t.channel]}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="num">
                    <div className="bar-cell">
                      <span className="mini-bar">
                        <span className={`ch-${t.channel}`} style={{ width: `${(t.spend / max) * 100}%` }} />
                      </span>
                      <span className="strong">{fmt.usd(t.spend)}</span>
                    </div>
                  </td>
                  {compare && <td className="num">{t.previous ? <Delta metric="spend" current={t.spend} previous={t.previous.spend} /> : <span className="faint">New</span>}</td>}
                  <td className="num">{fmt.int(t.conversions)}</td>
                  <td className="num">{fmt.usdCents(t.cpa)}</td>
                  <td className="num">{fmt.usd(t.revenue)}</td>
                  <td className="num strong">{fmt.roas(t.roas)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
