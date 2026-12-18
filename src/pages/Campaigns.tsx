import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Columns3, Download, ListFilter, Loader2, Search, SearchX, X } from 'lucide-react';
import type { Coverage } from '../domain/coverage';
import type { DateRange } from '../domain/dates';
import { campaignSummaries, derive, type CampaignStatus, type CampaignSummary, type MetricKey } from '../domain/metrics';
import { toCsv } from '../domain/csv';
import { CHANNEL_NAME, CHANNELS, addInto, zeroTotals, type Channel, type FactRow } from '../domain/types';
import { ReportHeader } from '../components/PageHeader';
import { Badge, Card, ChannelDot, Dropdown, EmptyState, Modal, download, useToast } from '../components/ui';
import { useReportControls } from '../report';
import { useSession } from '../session';
import { useWorkspace } from '../state';
import { dates, fmt } from '../ui/format';
import { COLUMN_PRESETS, METRICS, TABLE_METRICS, type ColumnPreset } from '../ui/metricMeta';
import { resolveRange } from '../ui/range';

const STATUS: Record<CampaignStatus, { label: string; tone: 'success' | 'neutral' | 'warning' }> = {
  active: { label: 'Active', tone: 'success' },
  paused: { label: 'Paused', tone: 'neutral' },
  idle: { label: 'No delivery', tone: 'neutral' },
};
const STATUS_ORDER: CampaignStatus[] = ['active', 'paused', 'idle'];

type SortKey = 'channel' | 'campaign' | 'status' | MetricKey;
interface Filters {
  query: string;
  channels: Channel[];
  statuses: CampaignStatus[];
  includeIdle: boolean;
}

function filterCampaigns(list: CampaignSummary[], f: Filters) {
  const q = f.query.trim().toLowerCase();
  return list.filter(
    (c) =>
      (f.includeIdle || c.spend > 0) &&
      (!q || c.campaign.toLowerCase().includes(q)) &&
      (!f.channels.length || f.channels.includes(c.channel)) &&
      (!f.statuses.length || f.statuses.includes(c.status)),
  );
}

function sortCampaigns(list: CampaignSummary[], [key, dir]: [SortKey, 1 | -1]) {
  return [...list].sort((a, b) => {
    if (key === 'channel') return (CHANNELS.indexOf(a.channel) - CHANNELS.indexOf(b.channel)) * dir || b.spend - a.spend;
    if (key === 'campaign') return a.campaign.localeCompare(b.campaign) * dir;
    if (key === 'status') return (STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)) * dir || b.spend - a.spend;
    const x = a[key];
    const y = b[key];
    // Blank ratios sort last either way.
    if (!Number.isFinite(x) || !Number.isFinite(y)) return Number.isFinite(x) ? -1 : Number.isFinite(y) ? 1 : 0;
    return (x - y) * dir;
  });
}

export function Campaigns() {
  const { coverage } = useWorkspace();
  if (!coverage) {
    return (
      <Card>
        <EmptyState icon={<SearchX size={22} />} title="No campaigns yet" action={<a className="btn btn-primary" href="#/upload">Upload data</a>} />
      </Card>
    );
  }
  return <CampaignsBody coverage={coverage} />;
}

function CampaignsBody({ coverage }: { coverage: Coverage }) {
  const { rows } = useWorkspace();
  const { selection } = useReportControls();
  const range = resolveRange(selection, coverage);
  const [filters, setFilters] = useState<Filters>({ query: '', channels: [], statuses: [], includeIdle: false });
  const [preset, setPreset] = useState<ColumnPreset | 'custom'>('overview');
  const [custom, setCustom] = useState<MetricKey[]>(COLUMN_PRESETS.overview.keys);
  const [sort, setSort] = useState<[SortKey, 1 | -1]>(['spend', -1]);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(15);
  const [exporting, setExporting] = useState(false);

  const columns: MetricKey[] = preset === 'custom' ? custom : COLUMN_PRESETS[preset].keys;
  const all = useMemo(() => campaignSummaries(rows, range, CHANNELS, coverage), [rows, coverage, range.from, range.to]);
  const list = useMemo(() => sortCampaigns(filterCampaigns(all, filters), sort), [all, filters, sort]);
  const total = derive(list.reduce((t, c) => addInto(t, c), zeroTotals()));
  const pages = Math.max(1, Math.ceil(list.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = list.slice(current * pageSize, current * pageSize + pageSize);

  const update = (patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(0);
  };
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const sortBy = (key: SortKey) => {
    setSort(([k, d]) => (k === key ? [k, d === 1 ? -1 : 1] : [key, key === 'campaign' || key === 'channel' || key === 'status' ? 1 : -1]));
    setPage(0);
  };
  const setColumn = (k: MetricKey, on: boolean) => {
    const next = TABLE_METRICS.filter((m) => (m === k ? on : columns.includes(m)));
    if (!next.length) return;
    const match = (Object.keys(COLUMN_PRESETS) as ColumnPreset[]).find((p) => COLUMN_PRESETS[p].keys.join() === next.join());
    setPreset(match ?? 'custom');
    setCustom(next);
  };

  const chips = [
    filters.channels.length > 0 && { key: 'channels', label: `Channel: ${filters.channels.map((c) => CHANNEL_NAME[c]).join(', ')}`, clear: () => update({ channels: [] }) },
    filters.statuses.length > 0 && { key: 'statuses', label: `Status: ${filters.statuses.map((s) => STATUS[s].label).join(', ')}`, clear: () => update({ statuses: [] }) },
    filters.includeIdle && { key: 'idle', label: 'Including campaigns with no spend', clear: () => update({ includeIdle: false, statuses: filters.statuses.filter((s) => s !== 'idle') }) },
  ].filter((c): c is { key: string; label: string; clear: () => void } => !!c);
  const filterCount = filters.channels.length + filters.statuses.length + (filters.includeIdle ? 1 : 0);

  const Th = ({ k, label, className = '' }: { k: SortKey; label: string; className?: string }) => {
    const on = sort[0] === k;
    return (
      <th className={`${className} ${on ? 'sorted' : ''}`} aria-sort={on ? (sort[1] < 0 ? 'descending' : 'ascending') : undefined}>
        <button type="button" className="sort-btn" onClick={() => sortBy(k)}>
          {label}
          {on ? sort[1] < 0 ? <ArrowDown size={12} /> : <ArrowUp size={12} /> : <ArrowDown size={12} className="sort-idle" />}
        </button>
      </th>
    );
  };

  return (
    <>
      <ReportHeader title="Campaigns" subtitle={`${fmt.int(list.length)} campaigns · ${dates.range(range.from, range.to)}`} coverage={coverage} />
      <Card flush>
        <div className="toolbar">
          <label className="search">
            <Search size={15} aria-hidden="true" />
            <input type="search" placeholder="Search campaigns" aria-label="Search campaigns" value={filters.query} onChange={(e) => update({ query: e.target.value })} />
          </label>
          <Dropdown
            label="Filters"
            trigger={(open) => (
              <button type="button" className={`btn ${filterCount ? 'btn-active' : ''}`} aria-expanded={open}>
                <ListFilter size={15} /> Filters{filterCount > 0 && <span className="count">{filterCount}</span>}
              </button>
            )}
          >
            {() => (
              <div className="menu-panel">
                <fieldset>
                  <legend>Channel</legend>
                  {CHANNELS.map((c) => (
                    <label key={c} className="check">
                      <input type="checkbox" checked={filters.channels.includes(c)} onChange={() => update({ channels: toggle(filters.channels, c) })} />
                      <ChannelDot channel={c} />
                      {CHANNEL_NAME[c]}
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>Status</legend>
                  {STATUS_ORDER.map((s) => (
                    <label key={s} className={`check ${s === 'idle' && !filters.includeIdle ? 'disabled' : ''}`} title={s === 'idle' && !filters.includeIdle ? 'Turn on "Include campaigns with no spend" first' : undefined}>
                      <input type="checkbox" disabled={s === 'idle' && !filters.includeIdle} checked={filters.statuses.includes(s)} onChange={() => update({ statuses: toggle(filters.statuses, s) })} />
                      {STATUS[s].label}
                    </label>
                  ))}
                </fieldset>
                <label className="switch-row">
                  <input type="checkbox" className="switch" checked={filters.includeIdle} onChange={(e) => update({ includeIdle: e.target.checked, statuses: e.target.checked ? filters.statuses : filters.statuses.filter((s) => s !== 'idle') })} />
                  Include campaigns with no spend
                </label>
              </div>
            )}
          </Dropdown>
          <div className="toolbar-r">
            <Dropdown
              label="Columns"
              align="right"
              trigger={(open) => (
                <button type="button" className="btn" aria-expanded={open}>
                  <Columns3 size={15} /> Columns
                </button>
              )}
            >
              {() => (
                <div className="menu-panel">
                  <fieldset>
                    <legend>Preset</legend>
                    <div className="seg seg-sm seg-full">
                      {(Object.keys(COLUMN_PRESETS) as ColumnPreset[]).map((p) => (
                        <button key={p} type="button" aria-pressed={preset === p} onClick={() => setPreset(p)}>
                          {COLUMN_PRESETS[p].label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend>{columns.length} columns shown</legend>
                    <div className="check-grid">
                      {TABLE_METRICS.map((k) => (
                        <label key={k} className="check">
                          <input type="checkbox" checked={columns.includes(k)} onChange={(e) => setColumn(k, e.target.checked)} />
                          {METRICS[k].label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
              )}
            </Dropdown>
            <button type="button" className="btn" onClick={() => setExporting(true)} disabled={!list.length}>
              <Download size={15} /> Export
            </button>
          </div>
        </div>
        {chips.length > 0 && (
          <div className="chips">
            {chips.map((c) => (
              <span key={c.key} className="chip">
                {c.label}
                <button type="button" onClick={c.clear} aria-label={`Remove ${c.label}`}>
                  <X size={12} />
                </button>
              </span>
            ))}
            <button type="button" className="link" onClick={() => update({ channels: [], statuses: [], includeIdle: false })}>
              Clear all
            </button>
          </div>
        )}

        {list.length === 0 ? (
          <EmptyState
            icon={<SearchX size={22} />}
            title="No campaigns match"
            action={
              <button type="button" className="btn" onClick={() => update({ query: '', channels: [], statuses: [], includeIdle: false })}>
                Clear search and filters
              </button>
            }
          >
            {filters.query ? `Nothing named like "${filters.query}" in this range.` : 'Try another range or fewer filters.'}
          </EmptyState>
        ) : (
          <>
            <div className="table-wrap table-scroll campaigns-table">
              <table className="table table-sticky">
                <thead>
                  <tr>
                    <Th k="campaign" label="Campaign" className="col-campaign" />
                    <Th k="channel" label="Channel" />
                    <Th k="status" label="Status" />
                    {columns.map((k) => (
                      <Th key={k} k={k} label={METRICS[k].label} className="num" />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="total-row">
                    <td className="col-campaign">All {fmt.int(list.length)} campaigns</td>
                    <td />
                    <td />
                    {columns.map((k) => (
                      <td key={k} className="num">
                        {METRICS[k].format(total[k])}
                      </td>
                    ))}
                  </tr>
                  {visible.map((c) => (
                    <tr key={`${c.channel}|${c.campaign}`}>
                      <td className="col-campaign" title={c.campaign}>
                        <span className="camp-name">{c.campaign}</span>
                      </td>
                      <td>
                        <span className="ch-label">
                          <ChannelDot channel={c.channel} />
                          {CHANNEL_NAME[c.channel]}
                        </span>
                      </td>
                      <td>
                        <Badge tone={STATUS[c.status].tone}>
                          <span className={`status-dot status-${c.status}`} />
                          {STATUS[c.status].label}
                        </Badge>
                      </td>
                      {columns.map((k) => (
                        <td key={k} className={`num ${sort[0] === k ? 'sorted' : ''}`}>
                          {METRICS[k].format(c[k])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <span className="meta">
                {fmt.int(current * pageSize + 1)}–{fmt.int(current * pageSize + visible.length)} of {fmt.int(list.length)}
              </span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(0);
                }}
              >
                {[15, 30, 60].map((n) => (
                  <option key={n} value={n}>
                    {n} per page
                  </option>
                ))}
              </select>
              <div className="pages">
                <button type="button" className="btn btn-icon" aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)}>
                  <ChevronLeft size={15} />
                </button>
                {Array.from({ length: pages }, (_, i) => (
                  <button key={i} type="button" className={`btn btn-icon ${i === current ? 'btn-current' : ''}`} aria-current={i === current ? 'page' : undefined} onClick={() => setPage(i)}>
                    {i + 1}
                  </button>
                ))}
                <button type="button" className="btn btn-icon" aria-label="Next page" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </>
        )}
      </Card>
      {exporting && <ExportDialog range={range} campaigns={list} columns={columns} rows={rows} includeIdle={filters.includeIdle} onClose={() => setExporting(false)} />}
    </>
  );
}

const compact = (d: string) => d.replace(/-/g, '');

function exportValue(k: MetricKey, v: number): number | string {
  if (!Number.isFinite(v)) return '';
  if (k === 'ctr' || k === 'cvr') return +(v * 100).toFixed(2);
  if (k === 'roas') return +v.toFixed(2);
  if (k === 'cpa' || k === 'cpc' || k === 'cpm' || k === 'spend' || k === 'revenue') return +v.toFixed(2);
  return Math.round(v * 100) / 100;
}
const exportHeader = (k: MetricKey) => (k === 'ctr' || k === 'cvr' ? `${METRICS[k].label} (%)` : k === 'roas' ? 'ROAS (x)' : ['spend', 'revenue', 'cpa', 'cpc', 'cpm'].includes(k) ? `${METRICS[k].label} (USD)` : METRICS[k].label);

function ExportDialog({ range, campaigns, columns, rows, includeIdle, onClose }: {
  range: DateRange;
  campaigns: CampaignSummary[];
  columns: MetricKey[];
  rows: FactRow[];
  includeIdle: boolean;
  onClose: () => void;
}) {
  const { dispatch } = useWorkspace();
  const by = useSession().user.name;
  const toast = useToast();
  const [format, setFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const [scope, setScope] = useState<'shown' | 'all'>('shown');
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const fileName = `northpine_campaigns_${compact(range.from)}-${compact(range.to)}.${format}`;
  const keys = scope === 'all' ? TABLE_METRICS : columns;

  const run = async () => {
    const summary = [['Channel', 'Campaign', 'Status', ...keys.map(exportHeader)], ...campaigns.map((c) => [CHANNEL_NAME[c.channel], c.campaign, STATUS[c.status].label, ...keys.map((k) => exportValue(k, c[k]))])];
    const picked = new Set(campaigns.map((c) => `${c.channel}|${c.campaign}`));
    const daily = rows
      .filter((r) => r.date >= range.from && r.date <= range.to && picked.has(`${r.channel}|${r.campaign}`) && (includeIdle || r.spend > 0))
      .sort((a, b) => a.date.localeCompare(b.date) || CHANNELS.indexOf(a.channel) - CHANNELS.indexOf(b.channel) || a.campaign.localeCompare(b.campaign));
    const dailySheet = [['Date', 'Channel', 'Campaign', 'Impressions', 'Clicks', 'Spend (USD)', 'Conversions', 'Revenue (USD)'], ...daily.map((r) => [r.date, CHANNEL_NAME[r.channel], r.campaign, r.impressions, r.clicks, r.spend, r.conversions, r.revenue])];
    setState({ busy: true });
    try {
      if (format === 'csv') {
        download(fileName, toCsv(summary));
      } else {
        const { default: writeXlsxFile } = await import('write-excel-file/browser');
        const head = (row: (string | number)[]) => row.map((v) => ({ value: String(v), fontWeight: 'bold' as const }));
        const blob = await writeXlsxFile([
          { sheet: 'Campaign summary', data: [head(summary[0]!), ...summary.slice(1)], columns: [{ width: 12 }, { width: 36 }, { width: 12 }, ...keys.map(() => ({ width: 15 }))], stickyRowsCount: 1 },
          { sheet: 'Daily rows', data: [head(dailySheet[0]!), ...dailySheet.slice(1)], columns: [{ width: 12 }, { width: 12 }, { width: 36 }, { width: 13 }, { width: 10 }, { width: 13 }, { width: 13 }, { width: 14 }], stickyRowsCount: 1 },
        ]).toBlob();
        download(fileName, blob);
      }
      const detail = format === 'csv' ? `${campaigns.length} campaigns` : `${campaigns.length} campaigns, ${daily.length} daily rows`;
      dispatch({ type: 'exported', by, fileName, detail });
      toast(`Downloaded ${fileName}`);
      onClose();
    } catch (e) {
      setState({ busy: false, error: `Export failed: ${e instanceof Error ? e.message : String(e)}` });
    }
  };

  return (
    <Modal
      title="Export campaigns"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={run} disabled={state.busy}>
            {state.busy ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
            {state.busy ? 'Preparing…' : 'Download'}
          </button>
        </>
      }
    >
      <p className="meta">
        {dates.range(range.from, range.to)} · {campaigns.length} campaigns · current filters and sort
      </p>
      <fieldset className="radio-cards">
        <legend>Format</legend>
        <label className={format === 'xlsx' ? 'on' : ''}>
          <input type="radio" name="fmt" checked={format === 'xlsx'} onChange={() => setFormat('xlsx')} />
          <span>
            <b>Excel (.xlsx)</b>
            <small>Campaign summary and daily rows, two sheets</small>
          </span>
        </label>
        <label className={format === 'csv' ? 'on' : ''}>
          <input type="radio" name="fmt" checked={format === 'csv'} onChange={() => setFormat('csv')} />
          <span>
            <b>CSV</b>
            <small>Campaign summary only</small>
          </span>
        </label>
      </fieldset>
      <fieldset className="inline-radios">
        <legend>Columns</legend>
        <label className="check">
          <input type="radio" name="scope" checked={scope === 'shown'} onChange={() => setScope('shown')} />
          Shown ({columns.length})
        </label>
        <label className="check">
          <input type="radio" name="scope" checked={scope === 'all'} onChange={() => setScope('all')} />
          All ({TABLE_METRICS.length})
        </label>
      </fieldset>
      <p className="meta">
        File name <code>{fileName}</code>
      </p>
      {state.error && <p className="error-text">{state.error}</p>}
    </Modal>
  );
}
