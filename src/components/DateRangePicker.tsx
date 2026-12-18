import { useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Coverage } from '../domain/coverage';
import type { DateRange } from '../domain/dates';
import type { ISODate } from '../domain/types';
import { dates } from '../ui/format';
import { PRESETS, presetRange, previousRange, resolveRange, shiftRange, type Preset, type RangeSelection } from '../ui/range';
import { Dropdown } from './ui';

interface Props {
  coverage: Coverage;
  selection: RangeSelection;
  compare: boolean;
  onChange: (selection: RangeSelection, compare: boolean) => void;
}

const isoOk = (v: string): v is ISODate => /^\d{4}-\d{2}-\d{2}$/.test(v);

export function DateRangePicker({ coverage, selection, compare, onChange }: Props) {
  const range = resolveRange(selection, coverage);
  return (
    <div className="drp">
      <button type="button" className="btn btn-icon" aria-label="Previous period" disabled={range.from <= coverage.earliest} onClick={() => onChange({ preset: 'custom', ...shiftRange(range, -1, coverage) }, compare)}>
        <ChevronLeft size={16} />
      </button>
      <Dropdown
        label="Choose a date range"
        align="right"
        trigger={(open) => (
          <button type="button" className="btn drp-main" aria-expanded={open}>
            <CalendarDays size={15} className="muted" />
            <span className="drp-preset">{PRESETS[selection.preset]}</span>
            <span className="drp-range">{dates.range(range.from, range.to)}</span>
            <ChevronDown size={14} className="muted" />
          </button>
        )}
      >
        {(close) => (
          <RangePanel
            coverage={coverage}
            initial={{ selection, range, compare }}
            onCancel={close}
            onApply={(s, c) => {
              onChange(s, c);
              close();
            }}
          />
        )}
      </Dropdown>
      <button type="button" className="btn btn-icon" aria-label="Next period" disabled={range.to >= coverage.latest} onClick={() => onChange({ preset: 'custom', ...shiftRange(range, 1, coverage) }, compare)}>
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

function RangePanel({
  coverage,
  initial,
  onApply,
  onCancel,
}: {
  coverage: Coverage;
  initial: { selection: RangeSelection; range: DateRange; compare: boolean };
  onApply: (s: RangeSelection, compare: boolean) => void;
  onCancel: () => void;
}) {
  const [preset, setPreset] = useState<Preset>(initial.selection.preset);
  const [draft, setDraft] = useState<DateRange>(initial.range);
  const [compare, setCompare] = useState(initial.compare);
  const prev = previousRange(draft, coverage);

  const pick = (p: Preset) => {
    setPreset(p);
    if (p !== 'custom') setDraft(presetRange(p, coverage));
  };
  const edit = (key: 'from' | 'to', v: string) => {
    if (!isoOk(v)) return;
    const next = { ...draft, [key]: v };
    setDraft(next.from <= next.to ? next : { from: next.to, to: next.from });
    setPreset('custom');
  };

  return (
    <div className="range-panel">
      <div className="range-presets" role="radiogroup" aria-label="Presets">
        {(Object.keys(PRESETS) as Preset[]).map((p) => (
          <button key={p} type="button" role="radio" aria-checked={preset === p} className={preset === p ? 'on' : ''} onClick={() => pick(p)}>
            {PRESETS[p]}
          </button>
        ))}
      </div>
      <div className="range-custom">
        <div className="range-inputs">
          <label>
            Start
            <input type="date" value={draft.from} min={coverage.earliest} max={coverage.latest} onChange={(e) => edit('from', e.target.value)} />
          </label>
          <label>
            End
            <input type="date" value={draft.to} min={coverage.earliest} max={coverage.latest} onChange={(e) => edit('to', e.target.value)} />
          </label>
        </div>
        <label className="switch-row">
          <input type="checkbox" className="switch" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
          Compare to previous period
        </label>
        <p className="meta">{compare ? (prev ? `${dates.range(prev.from, prev.to)}` : 'No data for the previous period') : 'No comparison'}</p>
        <p className="meta faint">
          Data available {dates.short(coverage.earliest)} – {dates.long(coverage.latest)}
        </p>
        <div className="row-end">
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onApply(preset === 'custom' ? { preset, ...draft } : { preset }, compare)}>
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}
