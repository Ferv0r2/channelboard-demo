import { useEffect, useState, type ReactNode } from 'react';
import { BarChart3, CircleAlert, History, LayoutDashboard, ListTree, LogOut, Upload as UploadIcon, Users as UsersIcon } from 'lucide-react';
import type { User } from './demo/seed';
import { ADVERTISER, SEED_USERS } from './demo/seed';
import { Logo } from './components/Logo';
import { Card, EmptyState, Skeleton, initials } from './components/ui';
import { Campaigns } from './pages/Campaigns';
import { ChangeLog } from './pages/ChangeLog';
import { Dashboard } from './pages/Dashboard';
import { Login } from './pages/Login';
import { Upload } from './pages/Upload';
import { Users } from './pages/Users';
import { ReportControlsProvider } from './report';
import { SessionContext } from './session';
import { useWorkspaceState } from './state';

type Route = 'dashboard' | 'campaigns' | 'upload' | 'users' | 'changes';

const NAV: { route: Route; label: string; icon: ReactNode; admin?: boolean; group: string }[] = [
  { route: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} />, group: 'Reports' },
  { route: 'campaigns', label: 'Campaigns', icon: <ListTree size={17} />, group: 'Reports' },
  { route: 'upload', label: 'Data upload', icon: <UploadIcon size={17} />, group: 'Data' },
  { route: 'users', label: 'Users', icon: <UsersIcon size={17} />, admin: true, group: 'Admin' },
  { route: 'changes', label: 'Change log', icon: <History size={17} />, admin: true, group: 'Admin' },
];
const PAGES: Record<Route, () => ReactNode> = { dashboard: Dashboard, campaigns: Campaigns, upload: Upload, users: Users, changes: ChangeLog };
const ROUTES = Object.keys(PAGES) as Route[];
const SESSION_KEY = 'cb.user';

function readRoute(): Route {
  const r = location.hash.replace(/^#\/?/, '');
  return (ROUTES as string[]).includes(r) ? (r as Route) : 'dashboard';
}

function useRoute(): Route {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const on = () => {
      setRoute(readRoute());
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function App() {
  const { state } = useWorkspaceState();
  const route = useRoute();
  const [email, setEmail] = useState(() => sessionStorage.getItem(SESSION_KEY));
  const users = state.status === 'ready' ? state.workspace.users : SEED_USERS;
  const user = users.find((u) => u.email === email && u.status === 'active') ?? null;

  const signIn = (u: User) => {
    sessionStorage.setItem(SESSION_KEY, u.email);
    setEmail(u.email);
  };
  const signOut = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setEmail(null);
  };

  // Staff who open an admin address land on the dashboard.
  const blocked = !!NAV.find((n) => n.route === route)?.admin && user?.role !== 'admin';
  useEffect(() => {
    if (user && blocked) history.replaceState(null, '', '#/dashboard');
  }, [user, blocked]);
  const shown: Route = blocked ? 'dashboard' : route;

  if (!user) return <Login users={users} onSignIn={signIn} />;

  const Page = PAGES[shown];
  return (
    <SessionContext.Provider value={{ user, signOut }}>
      <ReportControlsProvider>
        <div className="app">
          <Sidebar route={shown} user={user} onSignOut={signOut} />
          <main className="main">
            <div className="main-inner">
              {state.status === 'loading' && <LoadingPage />}
              {state.status === 'error' && (
                <Card>
                  <EmptyState icon={<CircleAlert size={22} />} title="The workspace failed to load" action={<button className="btn" onClick={() => location.reload()}>Reload</button>}>
                    {state.message}
                  </EmptyState>
                </Card>
              )}
              {state.status === 'ready' && <Page />}
              <footer className="app-foot">Demo: fictional data · {ADVERTISER} and every campaign, user, and number here are invented.</footer>
            </div>
          </main>
        </div>
      </ReportControlsProvider>
    </SessionContext.Provider>
  );
}

function Sidebar({ route, user, onSignOut }: { route: Route; user: User; onSignOut: () => void }) {
  const items = NAV.filter((n) => !n.admin || user.role === 'admin');
  const groups = [...new Set(items.map((n) => n.group))];
  return (
    <aside className="side">
      <div className="side-brand">
        <Logo />
        <span>Channelboard</span>
      </div>
      <div className="side-adv">
        <span className="adv-mark">N</span>
        <span className="side-text">
          <b>{ADVERTISER}</b>
          <small>Advertiser · USD</small>
        </span>
      </div>
      <nav className="side-nav" aria-label="Main">
        {groups.map((g) => (
          <div key={g} className="side-group">
            <span className="side-group-label">{g}</span>
            {items
              .filter((n) => n.group === g)
              .map((n) => (
                <a key={n.route} href={`#/${n.route}`} aria-current={route === n.route ? 'page' : undefined} title={n.label}>
                  {n.icon}
                  <span className="side-text">{n.label}</span>
                </a>
              ))}
          </div>
        ))}
      </nav>
      <div className="side-user">
        <span className="avatar">{initials(user.name, user.email)}</span>
        <span className="side-text">
          <b>{user.name}</b>
          <small>{user.role === 'admin' ? 'Admin' : 'Staff'}</small>
        </span>
        <button type="button" className="icon-btn" onClick={onSignOut} aria-label="Sign out" title="Sign out">
          <LogOut size={16} />
        </button>
      </div>
    </aside>
  );
}

function LoadingPage() {
  return (
    <div aria-busy="true" aria-label="Loading workspace">
      <header className="page-head">
        <div>
          <Skeleton w={180} h={26} />
          <div style={{ height: 8 }} />
          <Skeleton w={240} h={13} />
        </div>
        <Skeleton w={320} h={36} r={8} />
      </header>
      <div className="kpis">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="kpi kpi-skel">
            <Skeleton w={70} h={12} />
            <Skeleton w={120} h={24} />
            <Skeleton w={90} h={12} />
          </div>
        ))}
      </div>
      <Card title="Daily trend">
        <div className="skel-chart">
          <BarChart3 size={22} className="faint" />
        </div>
      </Card>
    </div>
  );
}
