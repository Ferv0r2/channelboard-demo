import { useState } from 'react';
import { ArrowRight, History } from 'lucide-react';
import type { ChangeAction } from '../demo/seed';
import { PageHeader } from '../components/PageHeader';
import { Avatar, Badge, Card, EmptyState } from '../components/ui';
import { useWorkspace } from '../state';
import { plural, stamp } from '../ui/format';
import { METRICS } from '../ui/metricMeta';

const GROUPS: Record<string, ChangeAction[] | null> = {
  All: null,
  Uploads: ['Upload'],
  'Row changes': ['Row replaced'],
  Users: ['Role changed', 'Status changed', 'User invited', 'Invite canceled'],
  Exports: ['Export'],
};
const TONE: Partial<Record<ChangeAction, 'accent' | 'warning' | 'neutral'>> = { 'Row replaced': 'warning', Upload: 'accent' };

export function ChangeLog() {
  const { workspace } = useWorkspace();
  const [group, setGroup] = useState('All');
  const actions = GROUPS[group];
  const list = workspace.changes.filter((c) => !actions || actions.includes(c.action));
  return (
    <>
      <PageHeader title="Change log" subtitle="Uploads, replaced values, user changes, and exports" />
      <div className="filter-row">
        <div className="seg" role="group" aria-label="Show">
          {Object.keys(GROUPS).map((g) => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>
              {g}
            </button>
          ))}
        </div>
        <p className="meta">{plural(list.length, 'entry', 'entries')}</p>
      </div>
      <Card flush>
        {list.length === 0 ? (
          <EmptyState icon={<History size={22} />} title="Nothing here yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id}>
                    <td className="nowrap">{stamp(c.at)}</td>
                    <td className="nowrap">
                    <span className="by-cell">
                      <Avatar name={c.by} size={22} />
                      {c.by}
                    </span>
                  </td>
                    <td>
                      <Badge tone={TONE[c.action] ?? 'neutral'}>{c.action}</Badge>
                    </td>
                    <td>
                      <span className="file-cell" title={c.target}>
                        {c.target}
                      </span>
                    </td>
                    <td>
                      {c.changes ? (
                        <span className="diffs">
                          {c.changes.map((d) => (
                            <span key={d.field} className="diff">
                              {METRICS[d.field].label} <span className="faint">{METRICS[d.field].format(d.before)}</span>
                              <ArrowRight size={12} className="faint" />
                              <b>{METRICS[d.field].format(d.after)}</b>
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span className="faint">{c.detail}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
