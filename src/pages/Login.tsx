import { useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { DEMO_PASSWORD, type User } from '../demo/seed';
import { Logo } from '../components/Logo';
import { Avatar } from '../components/ui';

const DEMO_ACCOUNTS = [
  { email: 'admin@demo', role: 'Admin', note: 'Everything, including users and the change log' },
  { email: 'staff@demo', role: 'Staff', note: 'Reports, exports, and uploads' },
];

export function Login({ users, onSignIn }: { users: User[]; onSignIn: (u: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const u = users.find((x) => x.email === email.trim().toLowerCase());
    if (!u || u.status === 'invited' || password !== DEMO_PASSWORD) return setError('Email or password is incorrect.');
    if (u.status === 'deactivated') return setError('This account is deactivated. Ask an admin to reactivate it.');
    onSignIn(u);
  };

  return (
    <div className="login">
      <aside className="login-art">
        <div className="login-brand">
          <Logo size={32} />
          <span>Channelboard</span>
        </div>
        <div className="login-pitch">
          <h1>Every ad channel, one report.</h1>
          <p>Upload the daily exports from Search, Social, and Video Ads. Channelboard reads each format, merges the numbers, and tells you when a channel is behind.</p>
        </div>
        <svg className="login-chart" viewBox="0 0 420 160" aria-hidden="true">
          <path d="M0 130 C40 120 60 96 100 100 S160 60 200 70 S260 30 300 44 S370 16 420 20" fill="none" stroke="rgba(255,255,255,.9)" strokeWidth="3" />
          <path d="M0 146 C50 140 80 128 120 126 S190 108 230 112 S300 90 340 94" fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="3" />
          <path d="M340 94 S390 84 420 86" fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="3" strokeDasharray="6 7" />
        </svg>
      </aside>
      <main className="login-main">
        <form className="login-form" onSubmit={submit} noValidate>
          <h2>Sign in</h2>
          <p className="meta">Northpine Outfitters workspace</p>
          <label className="field">
            Email
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            Password
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <p className="error-text" role="alert">
            {error}
          </p>
          <button type="submit" className="btn btn-primary btn-block">
            Sign in <ArrowRight size={15} />
          </button>
          <div className="demo-accounts">
            <p className="meta">Demo accounts · password {DEMO_PASSWORD}</p>
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
                className="demo-account"
                onClick={() => {
                  setEmail(a.email);
                  setPassword(DEMO_PASSWORD);
                  setError('');
                }}
              >
                <Avatar name={users.find((u) => u.email === a.email)?.name ?? ''} email={a.email} />
                <span>
                  <b>{a.email}</b>
                  <small>
                    {a.role} · {a.note}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </form>
        <p className="foot-note">Demo: fictional data</p>
      </main>
    </div>
  );
}
