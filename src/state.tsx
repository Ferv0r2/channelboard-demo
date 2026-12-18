import { createContext, useContext, useEffect, useMemo, useReducer, type Dispatch, type ReactNode } from 'react';
import { computeCoverage, type Coverage } from './domain/coverage';
import { applyUpsert, changedRows, type UpsertPlan } from './domain/upsert';
import type { FactRow } from './domain/types';
import { buildSeed, fieldChanges, rowLabel, type ChangeEntry, type Role, type UploadEntry, type User } from './demo/seed';
import { nowStamp } from './ui/format';

export interface Workspace {
  facts: ReadonlyMap<string, FactRow>;
  uploads: UploadEntry[];
  changes: ChangeEntry[];
  users: User[];
}

type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; workspace: Workspace };

export type Action =
  | { type: 'loaded'; workspace: Workspace }
  | { type: 'failed'; message: string }
  | { type: 'upload-applied'; plan: UpsertPlan; entry: UploadEntry }
  | { type: 'upload-failed'; entry: UploadEntry }
  | { type: 'exported'; by: string; fileName: string; detail: string }
  | { type: 'user-invited'; by: string; email: string; role: Role }
  | { type: 'role-changed'; by: string; email: string; role: Role }
  | { type: 'status-toggled'; by: string; email: string }
  | { type: 'invite-canceled'; by: string; email: string };

let seq = 0;
const nextId = () => `e${++seq}`;
const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', staff: 'Staff' };
const STATUS_LABEL: Record<User['status'], string> = { active: 'Active', invited: 'Invited', deactivated: 'Deactivated' };
const who = (u: User) => (u.name ? `${u.name} (${u.email})` : u.email);

function log(w: Workspace, ...entries: Omit<ChangeEntry, 'id' | 'at'>[]): ChangeEntry[] {
  const at = nowStamp();
  return [...entries.map((e) => ({ ...e, id: nextId(), at })).reverse(), ...w.changes];
}

function reduceWorkspace(w: Workspace, a: Action): Workspace {
  switch (a.type) {
    case 'upload-applied': {
      const { plan, entry } = a;
      const replacedLog = changedRows(plan).map((r) => ({
        by: entry.by,
        action: 'Row replaced' as const,
        target: rowLabel(r.after),
        detail: '',
        changes: fieldChanges(r.before, r.after),
      }));
      return {
        ...w,
        facts: applyUpsert(w.facts, plan),
        uploads: [entry, ...w.uploads],
        changes: log(w, { by: entry.by, action: 'Upload', target: entry.fileName, detail: uploadDetail(entry) }, ...replacedLog),
      };
    }
    case 'upload-failed':
      return {
        ...w,
        uploads: [a.entry, ...w.uploads],
        changes: log(w, { by: a.entry.by, action: 'Upload', target: a.entry.fileName, detail: `Failed: ${a.entry.failure}` }),
      };
    case 'exported':
      return { ...w, changes: log(w, { by: a.by, action: 'Export', target: a.fileName, detail: a.detail }) };
    case 'user-invited': {
      const expires = new Date(Date.now() + 7 * 864e5);
      const user: User = { email: a.email, name: '', role: a.role, status: 'invited', lastSeen: null, added: nowStamp().slice(0, 10), inviteExpires: nowStamp(expires).slice(0, 10) };
      return { ...w, users: [...w.users, user], changes: log(w, { by: a.by, action: 'User invited', target: a.email, detail: ROLE_LABEL[a.role] }) };
    }
    case 'role-changed': {
      const u = w.users.find((x) => x.email === a.email);
      if (!u || u.role === a.role) return w;
      return {
        ...w,
        users: w.users.map((x) => (x === u ? { ...x, role: a.role } : x)),
        changes: log(w, { by: a.by, action: 'Role changed', target: who(u), detail: `${ROLE_LABEL[u.role]} to ${ROLE_LABEL[a.role]}` }),
      };
    }
    case 'status-toggled': {
      const u = w.users.find((x) => x.email === a.email);
      if (!u || u.status === 'invited') return w;
      const status = u.status === 'active' ? 'deactivated' : 'active';
      return {
        ...w,
        users: w.users.map((x) => (x === u ? { ...x, status } : x)),
        changes: log(w, { by: a.by, action: 'Status changed', target: who(u), detail: `${STATUS_LABEL[u.status]} to ${STATUS_LABEL[status]}` }),
      };
    }
    case 'invite-canceled':
      return {
        ...w,
        users: w.users.filter((x) => x.email !== a.email),
        changes: log(w, { by: a.by, action: 'Invite canceled', target: a.email, detail: '' }),
      };
    default:
      return w;
  }
}

function reducer(s: State, a: Action): State {
  if (a.type === 'loaded') return { status: 'ready', workspace: a.workspace };
  if (a.type === 'failed') return { status: 'error', message: a.message };
  if (s.status !== 'ready') return s;
  return { status: 'ready', workspace: reduceWorkspace(s.workspace, a) };
}

export function uploadDetail(e: Pick<UploadEntry, 'added' | 'replaced' | 'changed' | 'errors'>): string {
  const parts = [`${e.added} new`, `${e.replaced} replaced${e.replaced ? ` (${e.changed} changed)` : ''}`];
  if (e.errors) parts.push(`${e.errors} ${e.errors === 1 ? 'error' : 'errors'}`);
  return parts.join(', ');
}

interface Ctx {
  state: State;
  dispatch: Dispatch<Action>;
}
const WorkspaceContext = createContext<Ctx | null>(null);

/** Simulated network latency, so the loading state is real and visible. */
const LOAD_DELAY_MS = 450;

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, { status: 'loading' });
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const seed = buildSeed();
        dispatch({ type: 'loaded', workspace: seed });
      } catch (e) {
        dispatch({ type: 'failed', message: e instanceof Error ? e.message : String(e) });
      }
    }, LOAD_DELAY_MS);
    return () => clearTimeout(t);
  }, []);
  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspaceState() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspaceState outside WorkspaceProvider');
  return ctx;
}

export interface ReadyWorkspace {
  workspace: Workspace;
  rows: FactRow[];
  coverage: Coverage | null;
  dispatch: Dispatch<Action>;
}

/** For pages rendered only once the workspace is ready. */
export function useWorkspace(): ReadyWorkspace {
  const { state, dispatch } = useWorkspaceState();
  if (state.status !== 'ready') throw new Error('Workspace is not ready');
  const { workspace } = state;
  const rows = useMemo(() => [...workspace.facts.values()], [workspace.facts]);
  const coverage = useMemo(() => computeCoverage(rows), [rows]);
  return { workspace, rows, coverage, dispatch };
}
