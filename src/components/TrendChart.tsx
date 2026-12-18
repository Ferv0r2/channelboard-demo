import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { DailyPoint, MetricKey } from '../domain/metrics';
import { CHANNEL_NAME } from '../domain/types';
import { HOLIDAYS } from '../demo/simulate';
import { dates } from '../ui/format';
import { METRICS } from '../ui/metricMeta';

function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e!.contentRect.width)));
    ro.observe(el);
    setW(Math.floor(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

function niceStep(raw: number): number {
  const e = 10 ** Math.floor(Math.log10(raw));
  const f = raw / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}

const M = { left: 60, right: 14, label: 22, gap: 26, bottom: 30 };

export function TrendChart({ points, metrics }: { points: DailyPoint[]; metrics: MetricKey[] }) {
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box);
  const [hover, setHover] = useState<number | null>(null);
  const n = points.length;
  const paneH = metrics.length > 1 ? 132 : 232;
  const height = metrics.length * (M.label + paneH) + (metrics.length - 1) * M.gap + M.bottom;
  const plotW = Math.max(1, width - M.left - M.right);
  const dx = plotW / Math.max(1, n - 1);
  const x = (i: number) => M.left + i * dx;

  const panes = metrics.map((key, slot) => {
    const values = points.map((p) => p.values[key]);
    const finite = values.filter(Number.isFinite);
    const max = Math.max(0, ...finite);
    const ticksWanted = metrics.length > 1 ? 2 : 4;
    let step = niceStep((max || 1) / ticksWanted);
    if (METRICS[key].integerTicks) step = Math.max(1, Math.ceil(step));
    const tickCount = Math.max(1, Math.ceil(max / step));
    const top = slot * (M.label + paneH + M.gap) + M.label;
    const y = (v: number) => top + paneH - (v / (step * tickCount)) * paneH;
    const P = (i: number) => `${x(i).toFixed(1)},${y(values[i]!).toFixed(1)}`;

    const line = { full: '', partial: '' };
    const ended = { full: -2, partial: -2 };
    for (let i = 1; i < n; i++) {
      if (!Number.isFinite(values[i - 1]!) || !Number.isFinite(values[i]!)) continue;
      const kind = points[i]!.missing.length || points[i - 1]!.missing.length ? 'partial' : 'full';
      line[kind] += (ended[kind] === i - 1 ? '' : `M${P(i - 1)}`) + `L${P(i)}`;
      ended[kind] = i;
    }
    let area = '';
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(values[i]!)) continue;
      let j = i;
      while (j + 1 < n && Number.isFinite(values[j + 1]!)) j++;
      if (j > i) {
        area += `M${x(i)},${top + paneH}`;
        for (let k = i; k <= j; k++) area += `L${P(k)}`;
        area += `L${x(j)},${top + paneH}Z`;
      }
      i = j;
    }
    const isolated = values.map((v, i) => Number.isFinite(v) && !Number.isFinite(values[i - 1] ?? NaN) && !Number.isFinite(values[i + 1] ?? NaN));
    return { key, slot, values, top, y, step, tickCount, line, area, isolated };
  });

  const stride = Math.max(1, Math.ceil(64 / dx));
  const xLabels: number[] = [];
  for (let i = n - 1; i >= 0; i -= stride) xLabels.push(i);

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    setHover(Math.max(0, Math.min(n - 1, Math.round((e.clientX - rect.left - M.left) / dx))));
  };

  const hp = hover === null ? null : points[hover]!;
  const tipLeft = hover === null ? 0 : x(hover) + 14 + 220 > width ? x(hover) - 14 - 220 : x(hover) + 14;

  return (
    <div className="chart" ref={box}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={`Daily ${metrics.map((k) => METRICS[k].label).join(' and ')}`}>
          <defs>
            {panes.map((p) => (
              <linearGradient key={p.slot} id={`fill-${p.slot}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" className={`stop-${p.slot}`} stopOpacity={0.16} />
                <stop offset="100%" className={`stop-${p.slot}`} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          {panes.map((p) => (
            <g key={p.key} className={`pane slot-${p.slot}`}>
              {metrics.length > 1 && (
                <text className="pane-label" x={M.left} y={p.top - 9}>
                  {METRICS[p.key].label}
                </text>
              )}
              {Array.from({ length: p.tickCount + 1 }, (_, i) => {
                const yy = p.y(p.step * i);
                return (
                  <g key={i}>
                    <line className={i ? 'grid' : 'baseline'} x1={M.left} x2={width - M.right} y1={yy} y2={yy} />
                    <text className="tick" x={M.left - 10} y={yy + 4} textAnchor="end">
                      {METRICS[p.key].tick(p.step * i)}
                    </text>
                  </g>
                );
              })}
              <path className="area" d={p.area} fill={`url(#fill-${p.slot})`} />
              {p.line.full && <path className="line" d={p.line.full} />}
              {p.line.partial && <path className="line partial" d={p.line.partial} />}
              {p.values.map((v, i) => p.isolated[i] && <circle key={i} className="pt" cx={x(i)} cy={p.y(v)} r={3} />)}
              {hover !== null && Number.isFinite(p.values[hover]!) && <circle className="pt hover" cx={x(hover)} cy={p.y(p.values[hover]!)} r={4.5} />}
            </g>
          ))}
          {xLabels.map((i) => (
            <text key={i} className="tick" x={x(i)} y={height - 9} textAnchor={i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}>
              {dates.short(points[i]!.date)}
            </text>
          ))}
          {hover !== null && <line className="guide" x1={x(hover)} x2={x(hover)} y1={M.label - 6} y2={height - M.bottom} />}
          <rect x={M.left - 8} y={0} width={plotW + 16} height={height - M.bottom} fill="transparent" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} />
        </svg>
      )}
      {hp && (
        <div className="chart-tip" style={{ left: tipLeft, top: M.label }}>
          <div className="chart-tip-head">
            {dates.weekday(hp.date)}, {dates.long(hp.date)}
            {HOLIDAYS[hp.date] && <span className="chart-tip-holiday">{HOLIDAYS[hp.date]}</span>}
          </div>
          {panes.map((p) => (
            <div key={p.key} className={`chart-tip-row slot-${p.slot}`}>
              <span>
                <i />
                {METRICS[p.key].label}
              </span>
              <b>{METRICS[p.key].format(p.values[hover!]!)}</b>
            </div>
          ))}
          {hp.missing.length > 0 && (
            <div className="chart-tip-note">
              {hp.empty ? 'No data yet' : `Missing ${hp.missing.map((c) => CHANNEL_NAME[c]).join(', ')}`}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function Sparkline({ values, active }: { values: number[]; active: boolean }) {
  const w = 96;
  const h = 28;
  const finite = values.filter(Number.isFinite);
  if (finite.length < 2) return <svg width={w} height={h} aria-hidden="true" />;
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const span = max - min || 1;
  let d = '';
  let pen = false;
  values.forEach((v, i) => {
    if (!Number.isFinite(v)) {
      pen = false;
      return;
    }
    const px = (i / (values.length - 1)) * (w - 4) + 2;
    const py = h - 3 - ((v - min) / span) * (h - 6);
    d += `${pen ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`;
    pen = true;
  });
  return (
    <svg className={`spark ${active ? 'on' : ''}`} width={w} height={h} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
