import { useRef, useState, type DragEvent } from 'react';
import { ArrowRight, CheckCircle2, CircleAlert, Download, FileSpreadsheet, FileUp, Loader2, RotateCcw, UploadCloud } from 'lucide-react';
import { computeCoverage } from '../domain/coverage';
import { decodeBytes } from '../domain/csv';
import { spanDays } from '../domain/dates';
import { parseExport, type ParsedExport, type RowError, type SkippedLine } from '../domain/parsers';
import { changedRows, planUpsert, type UpsertPlan } from '../domain/upsert';
import { CHANNEL_NAME, CHANNELS, type ISODate } from '../domain/types';
import { SAMPLE_FILES, fieldChanges, uploadDetail, type SampleFile, type UploadEntry } from '../demo/seed';
import { PageHeader } from '../components/PageHeader';
import { Avatar, Badge, Card, ChannelDot, ChannelLabel, EmptyState } from '../components/ui';
import { useSession } from '../session';
import { useWorkspace } from '../state';
import { dates, fmt, nowStamp, plural, stamp } from '../ui/format';
import { METRICS } from '../ui/metricMeta';

const MAX_BYTES = 5_000_000;

interface Pending {
  fileName: string;
  encoding: string;
  parsed: ParsedExport;
}

type Phase =
  | { kind: 'idle' }
  | { kind: 'reading'; fileName: string }
  | { kind: 'preview'; pending: Pending }
  | { kind: 'applied'; pending: Pending; plan: UpsertPlan; asOfBefore: ISODate | null }
  | { kind: 'failed'; fileName: string; error: string };

const sampleUrl = (s: SampleFile) => `${import.meta.env.BASE_URL}samples/${encodeURIComponent(s.fileName)}`;

function periodOf(p: ParsedExport) {
  const ds = p.rows.map((r) => r.date).sort();
  return ds.length ? { from: ds[0]!, to: ds.at(-1)! } : null;
}

export function Upload() {
  const { workspace, coverage, dispatch } = useWorkspace();
  const { user } = useSession();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });

  const fail = (fileName: string, error: string) => {
    const entry: UploadEntry = { id: crypto.randomUUID(), at: nowStamp(), by: user.name, fileName, channel: null, period: null, rows: 0, added: 0, replaced: 0, changed: 0, errors: 0, failure: error };
    dispatch({ type: 'upload-failed', entry });
    setPhase({ kind: 'failed', fileName, error });
  };

  const read = async (fileName: string, load: () => Promise<ArrayBuffer>) => {
    setPhase({ kind: 'reading', fileName });
    let bytes: ArrayBuffer;
    try {
      bytes = await load();
    } catch {
      fail(fileName, "Couldn't read the file.");
      return;
    }
    if (bytes.byteLength > MAX_BYTES) return fail(fileName, 'Files over 5 MB are not accepted.');
    const { text, encoding } = decodeBytes(new Uint8Array(bytes));
    const parsed = parseExport(text);
    if (!parsed.ok) return fail(fileName, parsed.error);
    setPhase({ kind: 'preview', pending: { fileName, encoding, parsed } });
  };

  const readFile = (f: File | undefined) => f && read(f.name, () => f.arrayBuffer());
  const readSample = (s: SampleFile) =>
    read(s.fileName, async () => {
      const res = await fetch(sampleUrl(s));
      if (!res.ok) throw new Error(String(res.status));
      return res.arrayBuffer();
    });

  const apply = (pending: Pending) => {
    const { parsed, fileName } = pending;
    const plan = planUpsert(workspace.facts, parsed.channel, parsed.rows);
    const entry: UploadEntry = {
      id: crypto.randomUUID(),
      at: nowStamp(),
      by: user.name,
      fileName,
      channel: parsed.channel,
      period: periodOf(parsed),
      rows: parsed.rows.length + parsed.errors.length,
      added: plan.added.length,
      replaced: plan.replaced.length,
      changed: changedRows(plan).length,
      errors: parsed.errors.length,
    };
    dispatch({ type: 'upload-applied', plan, entry });
    setPhase({ kind: 'applied', pending, plan, asOfBefore: coverage?.asOf ?? null });
  };

  return (
    <>
      <PageHeader title="Data upload" subtitle="Daily campaign exports from each channel, merged into one report" />
      <div className="fresh-grid">
        {CHANNELS.map((c) => {
          const span = coverage?.spans[c];
          const behind = span && coverage ? spanDays(span.last, coverage.latest) - 1 : 0;
          return (
            <div key={c} className="fresh">
              <ChannelLabel channel={c} />
              <span className="fresh-date">{span ? dates.long(span.last) : 'No data'}</span>
              <span className="fresh-sub">
                {!span ? <Badge>Waiting for first upload</Badge> : behind > 0 ? <Badge tone="warning">{plural(behind, 'day')} behind</Badge> : <Badge tone="success">Up to date</Badge>}
              </span>
            </div>
          );
        })}
      </div>

      <div className="upload-grid">
        <Card title="Upload a file" className="upload-main">
          {phase.kind === 'idle' && <DropZone onFile={readFile} />}
          {phase.kind === 'reading' && (
            <div className="reading">
              <Loader2 size={20} className="spin" />
              <div>
                <b>Reading {phase.fileName}</b>
                <p className="meta">Detecting the channel and checking every row</p>
              </div>
            </div>
          )}
          {phase.kind === 'failed' && (
            <div className="result result-failed" role="alert">
              <CircleAlert size={20} />
              <div>
                <b>{phase.fileName} was not applied</b>
                <p>{phase.error}</p>
              </div>
              <button type="button" className="btn" onClick={() => setPhase({ kind: 'idle' })}>
                <RotateCcw size={14} /> Try another file
              </button>
            </div>
          )}
          {phase.kind === 'preview' && (
            <Preview pending={phase.pending} plan={planUpsert(workspace.facts, phase.pending.parsed.channel, phase.pending.parsed.rows)} onCancel={() => setPhase({ kind: 'idle' })} onApply={() => apply(phase.pending)} />
          )}
          {phase.kind === 'applied' && <Result phase={phase} onDone={() => setPhase({ kind: 'idle' })} />}
        </Card>

        <Card title="Sample files" className="samples">
          <ul className="sample-list">
            {SAMPLE_FILES.map((s) => (
              <li key={s.id}>
                <span className={`sample-icon ch-soft-${s.channel}`}>
                  <FileSpreadsheet size={16} />
                </span>
                <div className="sample-text">
                  <b>{s.title}</b>
                  <span>{s.note}</span>
                </div>
                <div className="sample-actions">
                  <a className="btn btn-icon" href={sampleUrl(s)} download={s.fileName} aria-label={`Download ${s.fileName}`} title="Download">
                    <Download size={15} />
                  </a>
                  <button type="button" className="btn btn-sm" onClick={() => readSample(s)} disabled={phase.kind === 'reading'}>
                    Upload
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <UploadHistory uploads={workspace.uploads} />
    </>
  );
}

function DropZone({ onFile }: { onFile: (f: File | undefined) => void }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    onFile(e.dataTransfer.files[0]);
  };
  return (
    <label
      className={`drop ${over ? 'drop-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <input ref={input} type="file" accept=".csv,.tsv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} />
      <span className="drop-icon">
        <UploadCloud size={22} />
      </span>
      <b>Drop a CSV export here, or browse</b>
      <span className="meta">Search, Social, and Video Ads exports as downloaded. The channel is detected from the header row.</span>
    </label>
  );
}

/** "3, 5–7, 9" */
function lineRanges(lines: number[]): string {
  const out: [number, number][] = [];
  for (const l of [...lines].sort((a, b) => a - b)) {
    const last = out.at(-1);
    if (last && l === last[1] + 1) last[1] = l;
    else out.push([l, l]);
  }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ');
}

function SkippedList({ skipped }: { skipped: SkippedLine[] }) {
  const groups = (['Title line', 'Period line', 'Total row'] as const)
    .map((kind) => ({ kind, lines: skipped.filter((s) => s.kind === kind).map((s) => s.line) }))
    .filter((g) => g.lines.length);
  if (!groups.length) return <p className="meta">None</p>;
  return (
    <ul className="plain-list">
      {groups.map((g) => (
        <li key={g.kind}>
          <span className="line-no">{g.lines.length > 1 ? 'Lines' : 'Line'} {lineRanges(g.lines)}</span>
          {g.lines.length > 1 ? `${g.lines.length} ${g.kind.toLowerCase()}s` : g.kind}
        </li>
      ))}
    </ul>
  );
}

function ErrorList({ errors }: { errors: RowError[] }) {
  return (
    <ul className="error-list">
      {errors.map((e) => (
        <li key={e.line}>
          <span className="line-no">Line {e.line}</span>
          {e.message}
        </li>
      ))}
    </ul>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'danger' | 'accent' }) {
  return (
    <div className={`stat ${tone ? `stat-${tone}` : ''}`}>
      <span className="stat-value">{fmt.int(value)}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

function Preview({ pending, plan, onCancel, onApply }: { pending: Pending; plan: UpsertPlan; onCancel: () => void; onApply: () => void }) {
  const { parsed, fileName, encoding } = pending;
  const period = periodOf(parsed);
  const campaigns = new Set(parsed.rows.map((r) => r.campaign)).size;
  const changed = changedRows(plan).length;
  return (
    <div className="preview">
      <div className="file-head">
        <span className={`sample-icon ch-soft-${parsed.channel}`}>
          <FileSpreadsheet size={18} />
        </span>
        <div>
          <b className="file-name">{fileName}</b>
          <div className="meta-row">
            <span>
              <ChannelDot channel={parsed.channel} /> {parsed.format}
            </span>
            <span>{period ? dates.range(period.from, period.to) : 'No valid rows'}</span>
            <span>{plural(campaigns, 'campaign')}</span>
            <span>{plural(parsed.rows.length + parsed.errors.length, 'data row')}</span>
            <span>{encoding}</span>
          </div>
        </div>
        <Badge tone="accent">Preview · not applied</Badge>
      </div>

      <div className="stats">
        <Stat label="New rows" value={plan.added.length} />
        <Stat label="Replaced, same values" value={plan.replaced.length - changed} />
        <Stat label="Replaced, values changed" value={changed} tone="accent" />
        <Stat label={parsed.errors.length === 1 ? 'Row error' : 'Row errors'} value={parsed.errors.length} tone={parsed.errors.length ? 'danger' : undefined} />
      </div>

      <div className="preview-grid">
        <section>
          <h3>Column mapping</h3>
          <div className="table-wrap">
            <table className="table table-compact">
              <thead>
                <tr>
                  <th>File column</th>
                  <th>Report field</th>
                  <th>Transform</th>
                </tr>
              </thead>
              <tbody>
                {parsed.mapping.map((m) => (
                  <tr key={m.source}>
                    <td className="mono">{m.source}</td>
                    <td>{m.target ?? <span className="faint">Not stored</span>}</td>
                    <td className="faint wrap">{m.transform}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="preview-side">
          <h3>Header row</h3>
          <p className="meta">Line {parsed.headerLine}</p>
          <h3>Skipped lines</h3>
          <SkippedList skipped={parsed.skipped} />
          <h3 className={parsed.errors.length ? 'danger-text' : ''}>{parsed.errors.length ? `${plural(parsed.errors.length, 'row')} will not be applied` : 'Row errors'}</h3>
          {parsed.errors.length ? <ErrorList errors={parsed.errors} /> : <p className="meta">None</p>}
        </section>
      </div>

      <div className="preview-foot">
        <span className="meta">Rows with the same channel, date, and campaign replace what is stored.</span>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={onApply} disabled={!parsed.rows.length}>
          <FileUp size={15} /> Apply {plural(parsed.rows.length, 'row')}
        </button>
      </div>
    </div>
  );
}

function Result({ phase, onDone }: { phase: Extract<Phase, { kind: 'applied' }>; onDone: () => void }) {
  const { workspace } = useWorkspace();
  const { pending, plan, asOfBefore } = phase;
  const changed = changedRows(plan);
  const asOf = computeCoverage(workspace.facts.values())?.asOf ?? null;
  return (
    <div className="preview">
      <div className="result result-ok" role="status">
        <CheckCircle2 size={20} />
        <div>
          <b>Applied {pending.fileName}</b>
          <p>
            {CHANNEL_NAME[plan.channel]} · {uploadDetail({ added: plan.added.length, replaced: plan.replaced.length, changed: changed.length, errors: pending.parsed.errors.length })}
            {asOf && asOf !== asOfBefore && (
              <>
                {' '}
                · Reports now run through <b>{dates.long(asOf)}</b>
              </>
            )}
          </p>
        </div>
        <a className="btn" href="#/dashboard">
          View dashboard <ArrowRight size={14} />
        </a>
      </div>

      <div className="stats">
        <Stat label="New rows" value={plan.added.length} />
        <Stat label="Replaced, same values" value={plan.replaced.length - changed.length} />
        <Stat label="Replaced, values changed" value={changed.length} tone="accent" />
        <Stat label={pending.parsed.errors.length === 1 ? 'Row error, skipped' : 'Row errors, skipped'} value={pending.parsed.errors.length} tone={pending.parsed.errors.length ? 'danger' : undefined} />
      </div>

      <div className="preview-grid">
        <section>
          <h3>Changed values · written to the change log</h3>
          {changed.length === 0 ? (
            <p className="meta">Every replaced row carried the same numbers.</p>
          ) : (
            <div className="table-wrap">
              <table className="table table-compact">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Campaign</th>
                    <th>Field</th>
                    <th className="num">Before</th>
                    <th className="num">After</th>
                  </tr>
                </thead>
                <tbody>
                  {changed.flatMap((r) =>
                    fieldChanges(r.before, r.after).map((c, i) => (
                      <tr key={`${r.after.date}|${r.after.campaign}|${c.field}`}>
                        <td>{i === 0 ? dates.short(r.after.date) : ''}</td>
                        <td>{i === 0 ? <span className="camp-name">{r.after.campaign}</span> : ''}</td>
                        <td>{METRICS[c.field].label}</td>
                        <td className="num faint">{METRICS[c.field].format(c.before)}</td>
                        <td className="num strong">{METRICS[c.field].format(c.after)}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="preview-side">
          <h3 className={pending.parsed.errors.length ? 'danger-text' : ''}>Row errors</h3>
          {pending.parsed.errors.length ? <ErrorList errors={pending.parsed.errors} /> : <p className="meta">None</p>}
          <h3>Skipped lines</h3>
          <SkippedList skipped={pending.parsed.skipped} />
        </section>
      </div>
      <div className="preview-foot">
        <span />
        <button type="button" className="btn" onClick={onDone}>
          <FileUp size={15} /> Upload another file
        </button>
      </div>
    </div>
  );
}

function UploadHistory({ uploads }: { uploads: UploadEntry[] }) {
  return (
    <Card title="Upload history" actions={<span className="meta">{plural(uploads.length, 'upload')}</span>}>
      {uploads.length === 0 ? (
        <EmptyState icon={<FileUp size={22} />} title="No uploads yet" />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Uploaded</th>
                <th>File</th>
                <th>Channel</th>
                <th>Data period</th>
                <th className="num">Rows</th>
                <th>Result</th>
                <th>By</th>
              </tr>
            </thead>
            <tbody>
              {uploads.map((u) => (
                <tr key={u.id}>
                  <td className="nowrap">{stamp(u.at)}</td>
                  <td>
                    <span className="file-cell file-cell-sm" title={u.fileName}>
                      {u.fileName}
                    </span>
                  </td>
                  <td>{u.channel ? <ChannelLabel channel={u.channel} /> : <span className="faint">Unknown</span>}</td>
                  <td className="nowrap">{u.period ? dates.range(u.period.from, u.period.to) : '–'}</td>
                  <td className="num">{u.failure ? '–' : fmt.int(u.rows)}</td>
                  <td>
                    {u.failure ? (
                      <span className="result-stack" title={u.failure}>
                        <Badge tone="danger">Failed</Badge>
                        <span className="faint clamp">{u.failure}</span>
                      </span>
                    ) : (
                      <span className="result-stack">
                        <Badge tone={u.errors ? 'warning' : 'success'}>{u.errors ? 'Applied with errors' : 'Applied'}</Badge>
                        <span className="faint">{uploadDetail(u)}</span>
                      </span>
                    )}
                  </td>
                  <td className="nowrap">
                    <span className="by-cell">
                      <Avatar name={u.by} size={22} />
                      {u.by}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
