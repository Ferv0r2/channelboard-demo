import { useState } from 'react';
import { Check, Minus, UserPlus } from 'lucide-react';
import type { Role, User } from '../demo/seed';
import { PageHeader } from '../components/PageHeader';
import { Badge, Card, Modal, initials } from '../components/ui';
import { useSession } from '../session';
import { useWorkspace } from '../state';
import { dates, stamp } from '../ui/format';
import type { ISODate } from '../domain/types';

const ROLE: Record<Role, string> = { admin: 'Admin', staff: 'Staff' };
const PERMISSIONS: [string, boolean, boolean][] = [
  ['View dashboard and campaigns', true, true],
  ['Export CSV and Excel', true, true],
  ['Upload channel data', true, true],
  ['Invite users and change roles', true, false],
  ['View the change log', true, false],
];

export function Users() {
  const { workspace, dispatch } = useWorkspace();
  const { user: me } = useSession();
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);

  return (
    <>
      <PageHeader title="Users" subtitle={`${workspace.users.length} people with access to Northpine Outfitters`}>
        <button type="button" className="btn btn-primary" onClick={() => setInviting(true)}>
          <UserPlus size={15} /> Invite user
        </button>
      </PageHeader>
      <div className="users-grid">
        <Card title="Members" flush>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last active</th>
                  <th>Added</th>
                  <th className="num" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {workspace.users.map((u) => {
                  const self = u.email === me.email;
                  return (
                    <tr key={u.email}>
                      <td>
                        <div className="person">
                          <span className={`avatar ${u.status !== 'active' ? 'avatar-muted' : ''}`}>{initials(u.name, u.email)}</span>
                          <div>
                            <div className="strong">
                              {u.name || <span className="faint">Pending invite</span>}
                              {self && <span className="faint"> · you</span>}
                            </div>
                            <div className="meta">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <Badge tone={u.role === 'admin' ? 'accent' : 'neutral'}>{ROLE[u.role]}</Badge>
                      </td>
                      <td>
                        {u.status === 'active' && <Badge tone="success">Active</Badge>}
                        {u.status === 'invited' && (
                          <span className="result-cell">
                            <Badge tone="warning">Invited</Badge>
                            <span className="faint">expires {dates.short(u.inviteExpires as ISODate)}</span>
                          </span>
                        )}
                        {u.status === 'deactivated' && <Badge>Deactivated</Badge>}
                      </td>
                      <td className="nowrap">{u.lastSeen ? stamp(u.lastSeen) : '–'}</td>
                      <td className="nowrap">{dates.long(u.added as ISODate)}</td>
                      <td className="num nowrap">
                        <div className="row-actions">
                          <button type="button" className="btn btn-sm" disabled={self} title={self ? "You can't change your own account" : undefined} onClick={() => setEditing(u)}>
                            Change role
                          </button>
                          {u.status === 'invited' ? (
                            <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'invite-canceled', by: me.name, email: u.email })}>
                              Cancel invite
                            </button>
                          ) : (
                            <button type="button" className="btn btn-sm" disabled={self} onClick={() => dispatch({ type: 'status-toggled', by: me.name, email: u.email })}>
                              {u.status === 'active' ? 'Deactivate' : 'Reactivate'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Role permissions" flush>
          <table className="table perm-table">
            <thead>
              <tr>
                <th>Action</th>
                <th className="center">Admin</th>
                <th className="center">Staff</th>
              </tr>
            </thead>
            <tbody>
              {PERMISSIONS.map(([label, admin, staff]) => (
                <tr key={label}>
                  <td>{label}</td>
                  {[admin, staff].map((ok, i) => (
                    <td key={i} className="center">
                      {ok ? <Check size={15} className="ok-icon" aria-label="Allowed" /> : <Minus size={15} className="faint" aria-label="Not allowed" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
      {inviting && <InviteDialog existing={workspace.users} onClose={() => setInviting(false)} onInvite={(email, role) => dispatch({ type: 'user-invited', by: me.name, email, role })} />}
      {editing && (
        <RoleDialog
          user={editing}
          onClose={() => setEditing(null)}
          onSave={(role) => {
            dispatch({ type: 'role-changed', by: me.name, email: editing.email, role });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function RoleChoice({ value, onChange }: { value: Role; onChange: (r: Role) => void }) {
  return (
    <fieldset className="radio-cards">
      <legend>Role</legend>
      {(['staff', 'admin'] as Role[]).map((r) => (
        <label key={r} className={value === r ? 'on' : ''}>
          <input type="radio" name="role" checked={value === r} onChange={() => onChange(r)} />
          <span>
            <b>{ROLE[r]}</b>
            <small>{r === 'admin' ? 'Everything, including users and the change log' : 'Reports, exports, and uploads'}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function InviteDialog({ existing, onClose, onInvite }: { existing: User[]; onClose: () => void; onInvite: (email: string, role: Role) => void }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('staff');
  const [error, setError] = useState('');
  const submit = () => {
    const e = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+$/.test(e)) return setError('Enter a valid email address.');
    if (existing.some((u) => u.email === e)) return setError('That email already has access.');
    onInvite(e, role);
    onClose();
  };
  return (
    <Modal
      title="Invite user"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={submit}>
            Send invite
          </button>
        </>
      }
    >
      <label className="field">
        Email
        <input type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder="name@company.com" />
      </label>
      <RoleChoice value={role} onChange={setRole} />
      <p className="meta">The invite link expires after 7 days.</p>
      {error && <p className="error-text">{error}</p>}
    </Modal>
  );
}

function RoleDialog({ user, onClose, onSave }: { user: User; onClose: () => void; onSave: (r: Role) => void }) {
  const [role, setRole] = useState<Role>(user.role);
  return (
    <Modal
      title={`Change role for ${user.name || user.email}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onSave(role)}>
            Save
          </button>
        </>
      }
    >
      <RoleChoice value={role} onChange={setRole} />
    </Modal>
  );
}
